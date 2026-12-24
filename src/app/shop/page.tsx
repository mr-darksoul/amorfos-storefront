import { Suspense } from "react";
import type { Metadata } from "next";
import ShopClient, { ShopView } from "@/components/ShopClient";
import { getAdminProducts } from "@/lib/adminProducts";
import { getAllRatingSummaries } from "@/lib/reviews";

export const metadata: Metadata = {
  title: "Shop Lab Certified Rudraksha",
  description:
    "Browse Amorfos Rudraksha — pendants, malas, combination pieces and loose beads. Filter by form, origin and mukhi. Every piece Lab Certified.",
  alternates: { canonical: "/shop" },
};

export const revalidate = 60;

export default async function ShopPage() {
  const [products, ratings] = await Promise.all([
    getAdminProducts(),
    getAllRatingSummaries(),
  ]);

  return (
    // The unfiltered shop is the fallback, so the static HTML already carries every product.
    <Suspense fallback={<ShopView products={products} ratings={ratings} />}>
      <ShopClient products={products} ratings={ratings} />
    </Suspense>
  );
}
