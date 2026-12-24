import type { Product } from "./types";

/**
 * The beads most people begin with. They lead the homepage and the default
 * ("Featured") order of the shop, so a first-time visitor meets an everyday
 * piece before a rare ₹19,499 one.
 */
export const STARTER_IDS = [
  "5-mukhi-nepal",
  "7-mukhi-nepal",
  "6-mukhi-nepal",
  "9-mukhi-indonesia",
];

const soldOut = (p: Product) => typeof p.stock === "number" && p.stock <= 0;

/** Buyable, photographed pieces first; then bestsellers, then starters; otherwise catalogue order. */
export function featuredOrder(list: Product[]): Product[] {
  const starter = (p: Product) => {
    const i = STARTER_IDS.indexOf(p.id);
    return i === -1 ? STARTER_IDS.length : i;
  };
  return [...list].sort(
    (a, b) =>
      Number(soldOut(a)) - Number(soldOut(b)) ||
      Number(!a.images.length) - Number(!b.images.length) ||
      Number(!!b.bestseller) - Number(!!a.bestseller) ||
      starter(a) - starter(b),
  );
}

/**
 * The one piece a collection page suggests first: someone arriving from an
 * assistant's answer about a bead shouldn't have to compare five near-identical
 * tiles. Buyable and photographed only; a starter if there is one, then
 * pendants, then the lowest price. Combinations are never suggested, because
 * those are chosen on a pandit's advice.
 */
export function startHere(list: Product[]): Product | null {
  const starter = (p: Product) => (STARTER_IDS.includes(p.id) ? 0 : 1);
  const pendant = (p: Product) => (p.category === "pendant" ? 0 : 1);
  return (
    list
      .filter((p) => !soldOut(p) && p.images.length > 0 && p.category !== "combination")
      .sort((a, b) => starter(a) - starter(b) || pendant(a) - pendant(b) || a.price - b.price)[0] ??
    null
  );
}

/** Plain facts behind the suggestion, taken from the listing itself. */
export function startHereReason(p: Product, list: Product[]): string {
  const size = p.beadSize && !/varies/i.test(p.beadSize) ? ` of ${p.beadSize.replace(/^~\s*/, "about ")}` : "";
  const what = p.category === "mala" ? "a mala" : "a single bead";
  const from = p.origin === "Mixed" ? "" : ` from ${p.origin}`;
  const inStock = list.filter((x) => !soldOut(x));
  const cheapest =
    inStock.length > 1 && inStock.every((x) => x.id === p.id || x.price > p.price)
      ? ", and the lowest-priced piece on this page"
      : "";
  return `It is ${what}${size}${from}, Lab Certified${cheapest}.`;
}
