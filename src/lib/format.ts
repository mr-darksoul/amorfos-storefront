/** Format a number of rupees as ₹1,499 (no paise). */
export function inr(amount: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amount);
}

/** Percentage off, rounded — e.g. discountPct(449, 899) => 50 */
export function discountPct(price: number, mrp: number): number {
  if (mrp <= price) return 0;
  return Math.round(((mrp - price) / mrp) * 100);
}

const ORIGIN_ADJ: Record<string, string> = {
  Nepal: "Nepali",
  Indonesia: "Indonesian",
  India: "Indian",
};

/**
 * Clean, shopper-facing product title. Stored names are long Amazon-era
 * keyword strings ("Amorfos® Certified 6 Mukhi Nepali Rudraksha Pendant,
 * Nepal (Brown)"); those stay as-is for the meta title, feed, orders and
 * invoices (SEO + records). On the page we show e.g. "6 Mukhi Nepali
 * Rudraksha Pendant". Single-mukhi pendants and malas are rebuilt from
 * structured fields; everything else gets the boilerplate stripped.
 */
export function displayName(p: {
  name: string;
  category: string;
  mukhi: number | null;
  origin: string;
}): string {
  const adj = ORIGIN_ADJ[p.origin];
  if (p.mukhi && adj && (p.category === "pendant" || p.category === "loose")) {
    const kind = p.category === "pendant" ? "Pendant" : "Bead";
    return `${p.mukhi} Mukhi ${adj} Rudraksha ${kind}`;
  }
  if (p.mukhi && p.category === "mala") {
    return `${p.mukhi} Mukhi Rudraksha Mala`;
  }
  // The trailing ", Nepal" / ", Indonesia" is stripped below, but for beads
  // without a mukhi number it can be the only thing telling two pieces apart
  // (Gauri Shankar Nepal ₹7,499 vs Indonesia ₹4,499). Keep it as an adjective,
  // the way the mukhi titles above do: "Gauri Shankar Nepali Rudraksha Pendant".
  // Only when the stored name itself names the origin; combinations are left as-is.
  let name = p.name;
  if (
    adj &&
    p.category !== "combination" &&
    new RegExp(`,\\s*${p.origin}\\b`).test(name) &&
    !new RegExp(`\\b${adj}\\b`, "i").test(name)
  ) {
    name = name.replace(/\bRudraksh(?:a)?s?\b|\bRudrakash\b/i, `${adj} Rudraksha`);
  }
  return name
    .replace(/Amorfos®?/gi, "")
    .replace(/\b(Lab\s+)?Certified\b/gi, "")
    .replace(/\bNatural\b/gi, "")
    .replace(/[(\s—-]*\bBrown\b\)?/gi, "")
    .replace(/\bRudraksh(?:a)?s?\b|\bRudrakash\b/gi, "Rudraksha")
    .replace(/,\s*(Nepal|Indonesia|India)\b/g, "")
    .replace(/\s*,\s*(?=,|$)/g, "")
    .replace(/\s{2,}/g, " ")
    .replace(/^[\s,—-]+|[\s,—-]+$/g, "")
    .trim();
}

/**
 * Some stored descriptions carry the catalogue template's "varies" placeholder
 * ("A hand-selected Nepal bead (approx. varies)…"). Show the real bead size
 * where the product has one, otherwise drop the phrase.
 */
export function displayDescription(p: { description: string; beadSize?: string }): string {
  const size = p.beadSize && !/varies/i.test(p.beadSize) ? p.beadSize.replace(/^~\s*/, "") : null;
  return p.description
    .replace(/\s*\(approx\. varies\)/gi, size ? ` (approx. ${size})` : "")
    .replace(/\s*Bead size approx\. varies\./gi, size ? ` Bead size approx. ${size}.` : "")
    .trim();
}
