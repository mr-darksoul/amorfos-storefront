"use client";

import Image from "next/image";
import Link from "next/link";
import type { Product } from "@/lib/types";
import type { RatingMap } from "@/lib/reviews";
import { inr, displayName } from "@/lib/format";
import { useCart } from "@/context/CartContext";
import Stars from "./Stars";

export default function ProductCard({
  product,
  ratings,
}: {
  product: Product;
  ratings?: RatingMap;
}) {
  const { add } = useCart();
  const title = displayName(product);
  const rating = product.mukhi && ratings ? ratings[product.mukhi] : null;
  const hasFirst = product.images.length > 0;
  const hasSecond = product.images.length > 1;
  const soldOut = typeof product.stock === "number" && product.stock <= 0;

  return (
    <div className="group relative flex flex-col">
      <div className="relative">
        <Link
          href={`/shop/${product.id}`}
          className="relative block aspect-square overflow-hidden rounded-sm bg-[#FDFBF7]"
        >
          {hasFirst ? (
            <Image
              src={product.images[0]}
              alt={product.name}
              fill
              sizes="(max-width: 768px) 50vw, 25vw"
              className={`object-contain transition-all duration-700 ${
                hasSecond ? "group-hover:opacity-0" : "group-hover:scale-105"
              }`}
            />
          ) : (
            <div
              role="img"
              aria-label={`${product.name} — photo coming soon`}
              className="absolute inset-0 flex flex-col items-center justify-center gap-1"
            >
              <span aria-hidden className="font-serif text-4xl text-ink-faint/60">
                {product.mukhi ?? "✦"}
              </span>
              <span aria-hidden className="text-xs text-ink-faint">Photo coming soon</span>
            </div>
          )}
          {hasSecond && (
            <Image
              src={product.images[1]}
              alt=""
              fill
              sizes="(max-width: 768px) 50vw, 25vw"
              className="object-contain opacity-0 transition-opacity duration-700 group-hover:opacity-100"
            />
          )}

          {/* Badges */}
          <div className="absolute left-3 top-3 flex flex-col gap-1.5">
            {product.bestseller && (
              <span className="rounded-full bg-dark/85 px-2.5 py-1 text-[0.6rem] uppercase tracking-[0.18em] text-gold-bright backdrop-blur-sm">
                Bestseller
              </span>
            )}
            {product.newArrival && (
              <span className="rounded-full bg-dark/85 px-2.5 py-1 text-[0.6rem] uppercase tracking-[0.18em] text-cream backdrop-blur-sm">
                New
              </span>
            )}
          </div>
          {soldOut && (
            <span className="absolute right-3 top-3 rounded-full bg-dark/85 px-2.5 py-1 text-[0.6rem] font-medium uppercase tracking-[0.14em] text-cream backdrop-blur-sm">
              Sold out
            </span>
          )}
        </Link>

        {/* Quick add, outside the link because a button can't nest in one. A hover
            bar with a mouse; on touch screens (no hover) an always-visible + button. */}
        {!soldOut && (
          <>
            <button
              onClick={() => add(product.id)}
              className="absolute inset-x-3 bottom-3 translate-y-3 rounded-sm bg-dark/95 py-2.5 text-[0.7rem] font-medium uppercase tracking-[0.18em] text-cream opacity-0 transition-all duration-300 hover:bg-gold focus-visible:translate-y-0 focus-visible:opacity-100 group-hover:translate-y-0 group-hover:opacity-100 [@media(hover:none)]:hidden"
              aria-label={`Quick add ${title} to cart`}
            >
              Quick add
            </button>
            <button
              onClick={() => add(product.id)}
              aria-label={`Add ${title} to cart`}
              className="absolute bottom-2 right-2 hidden size-11 place-items-center rounded-full border border-line-strong bg-paper/95 text-ink shadow-sm active:border-gold active:bg-gold active:text-cream [@media(hover:none)]:grid"
            >
              <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
                <path d="M12 5v14M5 12h14" strokeLinecap="round" />
              </svg>
            </button>
          </>
        )}
      </div>

      <div className="mt-3 flex flex-col gap-1">
        <p className="text-xs text-ink-faint">
          {product.category === "combination" ? "Combination" : product.categoryLabel}, {product.origin === "Mixed" ? "mixed origin" : product.origin}
        </p>
        <Link href={`/shop/${product.id}`} title={title}>
          <h3 className="line-clamp-3 font-serif text-lg leading-snug transition-colors hover:text-gold sm:text-xl">
            {title}
          </h3>
        </Link>
        <div className="mt-1 flex items-baseline gap-2">
          <span className="text-base tabular-nums text-ink">{inr(product.price)}</span>
        </div>
        {rating && (
          <div className="mt-1 flex items-center gap-1.5">
            <Stars
              rating={rating.average}
              label={`Rated ${rating.average.toFixed(1)} out of 5 from ${rating.total} reviews`}
            />
            <span className="text-xs tabular-nums text-ink-faint">
              {rating.average.toFixed(1)} ({rating.total})
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
