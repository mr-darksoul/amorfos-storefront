import { displayName } from "./format";
import type { Product } from "./types";

/** Hindi numerals people type before "mukhi" → face count. */
const HINDI_NUMBERS: Record<string, number> = {
  ek: 1, do: 2, teen: 3, char: 4, chaar: 4, panch: 5, paanch: 5, chhe: 6, cheh: 6, chah: 6,
  saat: 7, sat: 7, aath: 8, ath: 8, nau: 9, das: 10, dus: 10, gyarah: 11, barah: 12,
  terah: 13, chaudah: 14,
};
const ENGLISH_NUMBERS: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, thirteen: 13, fourteen: 14,
};

/** Words that describe everything we sell, so they can't narrow a search. */
const NOISE = new Set([
  "rudraksha", "rudraksh", "rudrakshas", "mukhi", "mukh", "face", "faced", "bead", "beads",
  "original", "certified", "lab", "real", "natural", "buy", "price", "online", "the", "a", "of",
  "for", "with", "and", "in", "silver", "amorfos",
]);

const SYNONYMS: Record<string, string> = {
  nepali: "nepal", indonesian: "indonesia", java: "indonesia", indian: "india",
  necklace: "mala", malas: "mala", pendants: "pendant", locket: "pendant",
  combo: "combination", combos: "combination", laxmi: "lakshmi", shiv: "shiva",
  guru: "jupiter", shani: "saturn", surya: "sun", chandra: "moon", mangal: "mars",
  budh: "mercury", budha: "mercury", shukra: "venus",
};

const normalise = (s: string) =>
  s
    .toLowerCase()
    .replace(/(\d)([a-z])/g, "$1 $2") // "5mukhi" → "5 mukhi"
    .replace(/[^a-z0-9 ]+/g, " ")
    .trim();

function faces(p: Product): number[] {
  if (p.mukhi !== null) return [p.mukhi];
  if (p.beads?.length) return p.beads.map((b) => b.mukhi);
  return (p.name.match(/\d+/g) ?? []).map(Number);
}

/** Every word must match; single beads of the searched mukhi rank above combinations. */
export function searchProducts(products: Product[], query: string): Product[] {
  const words = normalise(query)
    .split(/\s+/)
    .filter((w) => w && !NOISE.has(w));
  if (words.length === 0) return normalise(query) ? products : [];

  const scored: { p: Product; score: number }[] = [];
  for (const p of products) {
    const title = normalise(`${displayName(p)} ${p.name}`);
    const rest = normalise(
      `${p.categoryLabel} ${p.origin} ${p.deity} ${p.planet} ${p.mukhiLabel} ${p.tagline}`,
    );
    let score = p.images.length ? 1 : 0;
    const matches = words.every((raw) => {
      const n = HINDI_NUMBERS[raw] ?? ENGLISH_NUMBERS[raw] ?? (/^\d+$/.test(raw) ? Number(raw) : null);
      if (n !== null && n <= 21) {
        if (p.mukhi === n) score += 6;
        else if (faces(p).includes(n)) score += 2;
        else return false;
        return true;
      }
      const w = SYNONYMS[raw] ?? raw;
      if (title.includes(w)) score += 3;
      else if (rest.includes(w)) score += 2;
      else return false;
      return true;
    });
    if (matches) scored.push({ p, score });
  }
  return scored.sort((a, b) => b.score - a.score || a.p.price - b.p.price).map((s) => s.p);
}
