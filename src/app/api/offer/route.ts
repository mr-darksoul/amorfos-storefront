import { NextResponse } from "next/server";
import { PROMO, WINDOW_MS } from "@/lib/promo";
import {
  OFFER_COOKIE,
  OFFER_COOKIE_MAX_AGE,
  makeOfferToken,
  offerCookieFrom,
  readOfferStart,
} from "@/lib/offerToken";

/**
 * Starts (once) and reports this visitor's limited-time offer window.
 * The first call sets a signed `amf_offer` cookie with the start time; later
 * calls return the same window, so reloading never restarts the countdown.
 */
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const now = Date.now();
  if (!PROMO.enabled) {
    return NextResponse.json({ enabled: false, now }, { headers: { "Cache-Control": "no-store" } });
  }

  let start = readOfferStart(offerCookieFrom(req));
  let token: string | null = null;
  if (start == null) {
    start = now;
    token = makeOfferToken(start);
    // Without a signing secret the server can't honour the window — don't advertise it.
    if (!token) {
      return NextResponse.json({ enabled: false, now }, { headers: { "Cache-Control": "no-store" } });
    }
  }

  const res = NextResponse.json(
    { enabled: true, now, expiresAt: start + WINDOW_MS, discountPct: PROMO.discountPct },
    { headers: { "Cache-Control": "no-store" } },
  );
  if (token) {
    res.cookies.set(OFFER_COOKIE, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: OFFER_COOKIE_MAX_AGE,
    });
  }
  return res;
}
