// Server-only (uses node:crypto and secrets) — never import from a client component.
import { createHmac, timingSafeEqual } from "node:crypto";
import { PROMO, WINDOW_MS } from "./promo";

/**
 * Server-signed start time for the limited-time offer window (see lib/promo.ts).
 * Cookie value: "<startMs>.<hmac>". The client can read nothing but the expiry
 * we hand it from /api/offer, and can't move its own start time forward.
 */
export const OFFER_COOKIE = "amf_offer";
export const OFFER_COOKIE_MAX_AGE = 30 * 24 * 60 * 60; // seconds — an expired window stays expired

function secret(): string | null {
  const s = process.env.OFFER_SIGNING_SECRET || process.env.RAZORPAY_KEY_SECRET || process.env.ADMIN_PASSWORD;
  return s ? `amf-offer:${s}` : null;
}

function sign(start: number): string | null {
  const key = secret();
  if (!key) return null;
  return createHmac("sha256", key).update(String(start)).digest("base64url");
}

export function makeOfferToken(start: number): string | null {
  const sig = sign(start);
  return sig ? `${start}.${sig}` : null;
}

/** Start time (ms) from a cookie value, or null if missing / tampered / from the future. */
export function readOfferStart(value: string | undefined | null): number | null {
  if (!value) return null;
  const [rawStart, sig] = value.split(".");
  const start = Number(rawStart);
  if (!Number.isFinite(start) || !sig || start > Date.now() + 60_000) return null;
  const expected = sign(start);
  if (!expected) return null;
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  return start;
}

/** Whether an order priced now still gets the offer discount. */
export function offerWindowOpen(start: number | null, now = Date.now()): boolean {
  if (!PROMO.enabled || start == null) return false;
  return now <= start + WINDOW_MS + PROMO.graceSeconds * 1000;
}

/** Pull our cookie out of a raw Cookie header (route handlers that only have Request). */
export function offerCookieFrom(req: Request): string | undefined {
  const header = req.headers.get("cookie") ?? "";
  const m = header.match(new RegExp(`(?:^|;\\s*)${OFFER_COOKIE}=([^;]+)`));
  return m ? decodeURIComponent(m[1]) : undefined;
}
