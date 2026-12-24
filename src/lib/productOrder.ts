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
