"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef } from "react";
import { useCart } from "@/context/CartContext";
import { useDialog } from "@/lib/useDialog";
import { inr, displayName } from "@/lib/format";
import { site } from "@/lib/site";
import { formatCountdown, useOffer } from "@/context/OfferContext";
import { promoFreeShipping, SHIPPING_FLAT } from "@/lib/promo";
import { codAllowed } from "@/lib/cod";
import { CloseIcon, MinusIcon, PlusIcon, ArrowIcon } from "./icons";

export default function CartDrawer() {
  const { items, isOpen, close, subtotal, setQty, remove, count } = useCart();
  const router = useRouter();
  const closeRef = useRef<HTMLButtonElement>(null);
  useDialog(isOpen, close, closeRef);

  const offer = useOffer();
  const { discount, shipping, total } = offer.totals(subtotal);
  const remaining = site.freeShippingThreshold - subtotal;
  const freeShip = shipping === 0;
  const progress = Math.min(100, (subtotal / site.freeShippingThreshold) * 100);

  return (
    <div
      className={`fixed inset-0 z-[60] transition-opacity duration-300 ${
        isOpen ? "opacity-100" : "pointer-events-none opacity-0"
      }`}
      inert={!isOpen}
    >
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={close} />

      <aside
        className={`absolute right-0 top-0 flex h-full w-full max-w-md flex-col bg-paper-raised shadow-soft transition-transform duration-400 ease-[cubic-bezier(0.16,1,0.3,1)] ${
          isOpen ? "translate-x-0" : "translate-x-full"
        }`}
        role="dialog"
        aria-modal="true"
        aria-label="Shopping cart"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-line px-6 py-3">
          <h2 className="font-serif text-2xl">
            Your Cart{" "}
            <span className="text-base text-ink-faint">({count})</span>
          </h2>
          <button
            ref={closeRef}
            onClick={close}
            aria-label="Close cart"
            className="-mr-2.5 grid size-11 place-items-center text-ink-dim hover:text-ink"
          >
            <CloseIcon className="size-6" />
          </button>
        </div>

        {/* Limited-time offer (lib/promo.ts) replaces the free-shipping meter while it runs */}
        {items.length > 0 && promoFreeShipping && (
          <div className="border-b border-line px-6 py-4 text-xs text-ink-dim">
            <span className="text-gold-soft">Free shipping on every order ✦</span>
            {offer.open && (
              <>
                {" "}· Extra {offer.discountPct}% off if you pay online in{" "}
                <span className="tabular-nums text-ink">{formatCountdown(offer.secondsLeft)}</span>
              </>
            )}
          </div>
        )}

        {/* Free shipping meter */}
        {items.length > 0 && !promoFreeShipping && (
          <div className="border-b border-line px-6 py-4">
            <p className="mb-2 text-xs text-ink-dim">
              {freeShip ? (
                <span className="text-gold-soft">You&apos;ve unlocked free shipping ✦</span>
              ) : (
                <>
                  Add <span className="text-gold-soft">{inr(remaining)}</span> more for free shipping
                </>
              )}
            </p>
            <div className="h-1 w-full overflow-hidden rounded-full bg-paper-soft">
              <div
                className="h-full rounded-full bg-gold transition-all duration-500"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>
        )}

        {/* Items */}
        <div className="flex-1 overflow-y-auto px-6">
          {items.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center gap-4 text-center">
              <p className="font-serif text-2xl text-ink-dim">Your cart is empty</p>
              <Link href="/shop" onClick={close} className="btn btn-outline">
                Explore the collection
              </Link>
            </div>
          ) : (
            <ul className="divide-y divide-line">
              {items.map((item) => (
                <li key={item.id} className="flex gap-4 py-5">
                  <Link
                    href={`/shop/${item.id}`}
                    onClick={close}
                    className="relative size-20 shrink-0 overflow-hidden rounded-sm bg-white"
                  >
                    {item.product.images[0] ? (
                      <Image
                        src={item.product.images[0]}
                        alt={item.product.name}
                        fill
                        sizes="80px"
                        className="object-contain"
                      />
                    ) : (
                      <span className="absolute inset-0 flex items-center justify-center font-serif text-xl text-ink-faint">
                        {item.product.mukhi ?? "✦"}
                      </span>
                    )}
                  </Link>

                  <div className="flex flex-1 flex-col">
                    <div className="flex justify-between gap-2">
                      <Link
                        href={`/shop/${item.id}`}
                        onClick={close}
                        className="font-serif text-lg leading-tight hover:text-gold-soft"
                      >
                        {displayName(item.product)}
                      </Link>
                      <button
                        onClick={() => remove(item.id)}
                        className="-m-2 self-start p-2 text-xs text-ink-faint underline underline-offset-2 hover:text-ink"
                        aria-label={`Remove ${item.product.name}`}
                      >
                        Remove
                      </button>
                    </div>
                    <p className="text-xs text-ink-faint">{item.product.mukhiLabel}</p>

                    <div className="mt-auto flex items-center justify-between pt-3">
                      <div className="flex items-center rounded-full border border-line-strong">
                        <button
                          onClick={() => setQty(item.id, item.qty - 1)}
                          className="grid size-10 place-items-center text-ink-dim hover:text-ink"
                          aria-label="Decrease quantity"
                        >
                          <MinusIcon className="size-4" />
                        </button>
                        <span className="w-5 text-center text-sm tabular-nums">{item.qty}</span>
                        <button
                          onClick={() => setQty(item.id, item.qty + 1)}
                          className="grid size-10 place-items-center text-ink-dim hover:text-ink"
                          aria-label="Increase quantity"
                        >
                          <PlusIcon className="size-4" />
                        </button>
                      </div>
                      <span className="text-sm tabular-nums text-ink">{inr(item.lineTotal)}</span>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Footer / checkout */}
        {items.length > 0 && (
          <div className="border-t border-line px-6 py-5">
            {discount > 0 && (
              <>
                <div className="flex items-center justify-between text-sm text-ink-dim">
                  <span>Subtotal</span>
                  <span className="tabular-nums">{inr(subtotal)}</span>
                </div>
                <div className="mb-1 flex items-center justify-between text-sm text-gold-soft">
                  <span>{offer.discountPct}% offer (pay online)</span>
                  <span className="tabular-nums">−{inr(discount)}</span>
                </div>
              </>
            )}
            <div className="mb-1 flex items-center justify-between">
              <span className="text-sm text-ink-dim">{discount > 0 ? "Total" : "Subtotal"}</span>
              <span className="font-serif text-2xl">{inr(total - shipping)}</span>
            </div>
            <p className="mb-4 text-xs text-ink-faint">
              {freeShip
                ? "Shipping is free."
                : `Shipping ₹${SHIPPING_FLAT} — free above ₹${site.freeShippingThreshold}.`}{" "}
              Taxes included.
            </p>

            <button
              onClick={() => { close(); router.push("/checkout"); }}
              className="btn btn-primary w-full"
            >
              Checkout
              <ArrowIcon className="size-4" />
            </button>
            <p className="mt-3 text-center text-[0.65rem] tracking-wide text-ink-faint">
              UPI · Cards · Netbanking{codAllowed(subtotal) && " · Cash on delivery"}
            </p>
          </div>
        )}
      </aside>
    </div>
  );
}
