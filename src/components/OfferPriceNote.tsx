"use client";

import { formatCountdown, useOffer } from "@/context/OfferContext";
import { discountFor } from "@/lib/promo";
import { inr } from "@/lib/format";

/**
 * Under the product price: what this piece costs with the visitor's
 * limited-time offer, and how long the window has left. Renders nothing once
 * the window is closed (or if the offer is off), so the page falls back to the
 * one honest price.
 */
export default function OfferPriceNote({ price }: { price: number }) {
  const offer = useOffer();
  if (!offer.open) return null;
  const offerPrice = price - discountFor(price, true);
  return (
    <p className="mt-2 inline-flex flex-wrap items-baseline gap-x-2 rounded-sm border border-gold/40 bg-paper-raised px-3 py-1.5 text-sm text-ink">
      <span>
        <span className="font-serif text-lg">{inr(offerPrice)}</span> with an extra {offer.discountPct}% off
      </span>
      <span className="text-xs text-ink-dim">
        if you order and pay online in <span className="tabular-nums text-gold-soft">{formatCountdown(offer.secondsLeft)}</span>
      </span>
    </p>
  );
}
