"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { PROMO, discountFor, shippingFor } from "@/lib/promo";

/**
 * Client view of the limited-time offer (lib/promo.ts). The window itself is
 * started and signed by /api/offer; this only counts it down. The server
 * re-checks the window when the order is created, so the UI can't grant a
 * discount the server won't honour.
 */
interface OfferState {
  /** Offer switched on and the server issued a window for this visitor. */
  enabled: boolean;
  /** Window still open (discount applies to an order placed now). */
  open: boolean;
  /** Whole seconds left in the window; 0 once closed. */
  secondsLeft: number;
  discountPct: number;
  /** Totals for a cart subtotal, using the live window state. */
  totals: (subtotal: number) => { discount: number; shipping: number; total: number };
}

const fallback: OfferState = {
  enabled: false,
  open: false,
  secondsLeft: 0,
  discountPct: PROMO.discountPct,
  totals: (subtotal) => {
    const shipping = shippingFor(subtotal);
    return { discount: 0, shipping, total: subtotal + shipping };
  },
};

const OfferContext = createContext<OfferState>(fallback);

export function OfferProvider({ children }: { children: ReactNode }) {
  const [expiresAt, setExpiresAt] = useState<number | null>(null);
  const [skew, setSkew] = useState(0); // server clock − browser clock (ms)
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!PROMO.enabled) return;
    let cancelled = false;
    fetch("/api/offer", { credentials: "same-origin", cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (cancelled || !d?.enabled || typeof d.expiresAt !== "number") return;
        setSkew(typeof d.now === "number" ? d.now - Date.now() : 0);
        setExpiresAt(d.expiresAt);
      })
      .catch(() => {
        /* offline / blocked: no countdown, normal prices */
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const secondsLeft = expiresAt == null ? 0 : Math.max(0, Math.ceil((expiresAt - (now + skew)) / 1000));
  const open = secondsLeft > 0;

  // Tick once a second only while there's a countdown to show.
  useEffect(() => {
    if (!open) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [open]);

  const value: OfferState = {
    enabled: expiresAt != null,
    open,
    secondsLeft,
    discountPct: PROMO.discountPct,
    totals: (subtotal) => {
      const discount = discountFor(subtotal, open);
      const shipping = shippingFor(subtotal);
      return { discount, shipping, total: subtotal - discount + shipping };
    },
  };

  return <OfferContext.Provider value={value}>{children}</OfferContext.Provider>;
}

export function useOffer(): OfferState {
  return useContext(OfferContext);
}

/** "10:42" */
export function formatCountdown(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}
