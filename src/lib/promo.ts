import { site } from "./site";

/**
 * Limited-time launch offer (added 2026-11-28; may be switched off later).
 *
 *  1. Free shipping on every order while `enabled`.
 *  2. An extra `discountPct`% off for each visitor who places the order within
 *     `windowMinutes` of first arriving on the site **and pays online**. Cash on
 *     delivery orders pay the normal price (lib/cod.ts), so every mention of the
 *     discount must say it is for online payment.
 *
 * The 11-minute window is REAL, not a decorative countdown: the start time is
 * signed by the server (`lib/offerToken.ts`, cookie `amf_offer`) when the
 * visitor first lands, `api/create-order` re-checks it before pricing, and an
 * expired window never restarts for that visitor (the cookie lives 30 days).
 * India's CCPA dark-pattern guidelines (2023) prohibit *false* urgency — a
 * timer that silently resets would be exactly that. Keep it honest.
 *
 * To switch the whole offer off: set `enabled: false` and deploy. Prices,
 * shipping text, schema, checkout and the server all read from here.
 * ALSO set Merchant Center (5913999099) → Shipping and returns → the India
 * policy back to "Flat rate ₹79" for orders under ₹999 (it was switched to
 * Free on 2026-11-28 to match this offer), or Shopping ads will promise free
 * shipping the site no longer gives.
 */
export const PROMO = {
  enabled: true,
  freeShipping: true,
  discountPct: 11,
  windowMinutes: 11,
  /** Extra seconds the server allows after the visible timer ends, for network lag at "Pay". */
  graceSeconds: 60,
} as const;

export const SHIPPING_FLAT = 79;

/** True while every order ships free because of the offer. */
export const promoFreeShipping = PROMO.enabled && PROMO.freeShipping;

/** Shipping charge for a cart subtotal (₹). */
export function shippingFor(subtotal: number): number {
  if (promoFreeShipping) return 0;
  return subtotal >= site.freeShippingThreshold ? 0 : SHIPPING_FLAT;
}

/** Offer discount (₹, rounded) for a subtotal, when this visitor's window is still open. */
export function discountFor(subtotal: number, windowOpen: boolean): number {
  if (!PROMO.enabled || !windowOpen || subtotal <= 0) return 0;
  return Math.round((subtotal * PROMO.discountPct) / 100);
}

export const WINDOW_MS = PROMO.windowMinutes * 60 * 1000;

/** Short shipping line for announcement bars and assurances. */
export const shippingHeadline = promoFreeShipping
  ? "Free shipping on every order"
  : `Free shipping above ₹${site.freeShippingThreshold}`;

/**
 * Shipping terms as a clause ("Prices include taxes; <clause>.") and in full
 * for the policy pages. Every page, FAQ, meta description and llms.txt reads
 * one of these: when they each carried their own wording, assistants were told
 * both "free on every order" and "₹79 below ₹999".
 */
export const shippingClause = promoFreeShipping
  ? "shipping is free on every order during our current offer"
  : `shipping is free above ₹${site.freeShippingThreshold} and a flat ₹${SHIPPING_FLAT} below that`;

export const shippingPolicy = promoFreeShipping
  ? `Shipping is free on every order for a limited time. When the offer ends, shipping will be free above ₹${site.freeShippingThreshold}, with a flat ₹${SHIPPING_FLAT} below that.`
  : `Free shipping on all orders above ₹${site.freeShippingThreshold}. A flat ₹${SHIPPING_FLAT} applies below that.`;
