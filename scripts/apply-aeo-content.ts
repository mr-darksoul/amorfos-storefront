/**
 * One-off content release for the December 2026 AEO fixes. These live in
 * Supabase, so a deploy alone does not change them:
 *   1. 11 and 13 Mukhi products: deity wording matched to the Journal guides.
 *   2. The "Lab Certified" guide: replaces the placeholder body that was live.
 *   3. Combinations: every bead is tested, but the finished piece has ONE certificate,
 *      so "each bead individually certified" is corrected in products and articles.
 *
 *   npx tsx scripts/apply-aeo-content.ts            # dry run, prints the changes
 *   npx tsx scripts/apply-aeo-content.ts --apply    # writes to the LIVE database
 *
 * --apply first saves the current rows to scripts/journal/backup-<time>.json.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { createClient } from "@supabase/supabase-js";
import { complianceCheck, validateShape } from "../src/lib/articleGenerator";
import { MUKHI_META } from "../src/lib/mukhi";
import type { Article, Product } from "../src/lib/types";

const here = dirname(fileURLToPath(import.meta.url));
const apply = process.argv.includes("--apply");
process.loadEnvFile(join(here, "..", ".env.local"));

const REPLACE: Record<11 | 13, [string, string][]> = {
  11: [
    ["Indra and the planet All planets", "Hanuman and the Eleven Rudras, and with all planets"],
    ["The Indra bead — ", "The Eleven Rudras bead — "],
    ["Linked to Indra, king of the celestial realm", "Linked to Hanuman and the eleven Rudras"],
    ["Ruled by Indra — ", "Ruled by Hanuman and the Eleven Rudras — "],
  ],
  13: [
    ["Kartikeya (Kamadeva)", "Indra and Kamadeva"],
    ["Linked to Kartikeya and the planet Venus", "Linked to Indra, Kamadeva and the planet Venus"],
  ],
};

// Order matters: the longer phrases contain the shorter ones.
const CERTIFICATE: [string, string][] = [
  [
    "Every bead in this combination is individually Lab Certified",
    "Every bead in this combination is individually lab tested, and the finished piece carries one Lab Certificate",
  ],
  [
    "Every bead is individually Lab Certified and the pendant is",
    "Every bead is individually lab tested, the finished piece carries one Lab Certificate, and the pendant is",
  ],
  [
    "Every bead is individually Lab Certified",
    "Every bead is individually lab tested, and the finished piece carries one Lab Certificate",
  ],
  [
    "Every bead individually Lab Certified",
    "Every bead lab tested, one Lab Certificate for the piece",
  ],
];

const ARTICLE_TEXT: Record<string, [string, string][]> = {
  "study-success-rudraksha-set": [
    [
      "is individually Lab Certified, confirming botanical authenticity and the true number of mukhis before the bead ever reaches you",
      "is individually lab tested, confirming botanical authenticity and the true number of mukhis, and the finished piece carries one Lab Certificate",
    ],
  ],
  "how-to-buy-authentic-rudraksha": [
    ["Every bead in our collection is individually Lab Certified", "Every piece in our collection is Lab Certified"],
    ["but the certificate accompanies each bead, and", "but the certificate accompanies each piece, and"],
  ],
  "rudraksha-combinations-explained": [
    [
      "is individually Lab Certified — tested for authenticity before being set into the final piece",
      "is individually lab tested before being set, and the final piece carries one Lab Certificate",
    ],
    [
      "is individually Lab Certified for authenticity before being assembled into the final pendant or bracelet",
      "is individually lab tested before being assembled, and the finished pendant or bracelet carries one Lab Certificate",
    ],
    [
      "Are the beads in Amorfos combination pieces individually certified?",
      "Is every bead in an Amorfos combination piece tested?",
    ],
  ],
};

const replaceAll = (s: string, pairs: [string, string][]) =>
  pairs.reduce((t, [a, b]) => t.split(a).join(b), s);

/** Applies replacements to every string in a JSON value. */
function deepReplace<T>(value: T, pairs: [string, string][]): T {
  return JSON.parse(JSON.stringify(value), (_, v) => (typeof v === "string" ? replaceAll(v, pairs) : v));
}

const swap = (s: string, m: 11 | 13) => replaceAll(s, REPLACE[m]);

function fixProduct(p: Product): Product {
  const out = { ...p };
  out.description = replaceAll(p.description, CERTIFICATE);
  out.benefits = p.benefits.map((b) => replaceAll(b, CERTIFICATE));
  if (p.mukhi === 11 || p.mukhi === 13) {
    const m = p.mukhi;
    out.deity = MUKHI_META[m].deity;
    out.tagline = swap(p.tagline, m);
    out.description = swap(out.description, m);
    out.benefits = out.benefits.map((b) => swap(b, m));
  }
  if (p.beads) {
    out.beads = p.beads.map((b) =>
      b.note && (b.mukhi === 11 || b.mukhi === 13) ? { ...b, note: swap(b.note, b.mukhi) } : b,
    );
  }
  return out;
}

async function main() {
  const db = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false },
  });

  const { data: rows, error } = await db.from("products").select("id, data");
  if (error) throw error;
  const changed = rows
    .map((r) => ({ id: r.id as string, before: r.data as Product, after: fixProduct(r.data as Product) }))
    .filter((r) => JSON.stringify(r.before) !== JSON.stringify(r.after));
  console.log(`Products to update: ${changed.length}`);
  for (const c of changed) {
    const stale = /Indra(?! and Kamadeva|, Kamadeva)|Kartikeya \(Kamadeva\)/.test(JSON.stringify(c.after));
    const what = [
      c.before.deity !== c.after.deity && `deity ${c.before.deity} -> ${c.after.deity}`,
      /ndividually Lab Certified/.test(JSON.stringify(c.before)) && "certificate wording",
      JSON.stringify(c.before.beads) !== JSON.stringify(c.after.beads) && "bead note",
    ].filter(Boolean);
    const left = stale || /ndividually Lab Certified/.test(JSON.stringify(c.after));
    console.log(`  ${c.id}: ${what.join(", ")}${left ? "  (!) old wording left" : ""}`);
  }

  const article = JSON.parse(
    readFileSync(join(here, "journal", "what-lab-certified-rudraksha-means.json"), "utf8"),
  ) as Article;
  const problems = [...validateShape(article), ...complianceCheck(article)];
  if (problems.length) throw new Error(`Guide rejected: ${problems.join(", ")}`);
  const { data: current, error: readErr } = await db
    .from("articles").select("data, status").eq("slug", article.slug).single();
  if (readErr) throw readErr;
  console.log(`Guide: ${article.slug} (${current.status}) — ${article.body.length} blocks, passes the copy rules`);

  const { data: articleRows, error: listErr } = await db
    .from("articles").select("slug, data").in("slug", Object.keys(ARTICLE_TEXT));
  if (listErr) throw listErr;
  const edits = articleRows.map((row) => {
    const pairs = ARTICLE_TEXT[row.slug as string];
    const text = JSON.stringify(row.data);
    const missing = pairs.filter(([a]) => !text.includes(a)).length;
    const after = deepReplace(row.data as Article, pairs);
    const bad = complianceCheck(after);
    if (missing || bad.length) throw new Error(`${row.slug}: ${missing} phrase(s) not found; ${bad.join(", ")}`);
    console.log(`Article: ${row.slug} — ${pairs.length} phrase(s)`);
    return { slug: row.slug as string, before: row.data as Article, after };
  });

  if (!apply) return console.log("\nDry run: nothing written. Add --apply to update the live database.");

  const backup = join(here, "journal", `backup-${new Date().toISOString().replace(/[:.]/g, "-")}.json`);
  writeFileSync(backup, JSON.stringify({ products: changed.map((c) => c.before), article: current, articles: edits.map((a) => a.before) }, null, 2));
  console.log(`Backup: ${backup}`);
  for (const c of changed) {
    const { error: e } = await db.from("products").update({ data: c.after }).eq("id", c.id);
    if (e) throw new Error(`${c.id}: ${e.message}`);
  }
  const { error: e } = await db
    .from("articles")
    .update({ data: article, updated_at: new Date().toISOString() })
    .eq("slug", article.slug);
  if (e) throw e;
  for (const a of edits) {
    const { error: err } = await db
      .from("articles")
      .update({ data: a.after, updated_at: new Date().toISOString() })
      .eq("slug", a.slug);
    if (err) throw new Error(`${a.slug}: ${err.message}`);
  }
  console.log("Done. Pages refresh within about a minute; llms.txt within an hour.");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
