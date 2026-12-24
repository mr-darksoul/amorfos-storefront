"use client";

import Image from "next/image";
import Link from "next/link";
import type { Product } from "@/lib/types";
import { displayName, inr } from "@/lib/format";
import { codAllowed } from "@/lib/cod";
import { shippingHeadline } from "@/lib/promo";
import { site } from "@/lib/site";
import { useCart } from "@/context/CartContext";
import { CheckIcon } from "./icons";
import Stars from "./Stars";

/**
 * The suggested first piece at the top of a collection page: one clear choice,
 * its price, and what comes with it, before the full grid.
 */
export default function StartHere({
  product,
  reason,
  rating,
}: {
  product: Product;
  reason: string;
  rating?: { average: number; total: number } | null;
}) {
  const { add } = useCart();
  const title = displayName(product);
  const href = `/shop/${product.id}`;
  const proof = [
    "Lab Certificate in the box",
    shippingHeadline,
    "7-day returns, unused and sealed",
    ...(codAllowed(product.price) ? ["Cash on delivery available"] : []),
  ];

  return (
    <section
      aria-labelledby="start-here"
      className="mb-10 grid grid-cols-[7rem_1fr] gap-x-4 gap-y-5 rounded-sm border border-line bg-paper-raised p-4 sm:grid-cols-[14rem_1fr] sm:gap-x-8 sm:p-6"
    >
      <Link
        href={href}
        className="relative block aspect-square self-start overflow-hidden rounded-sm bg-[#FDFBF7] sm:row-span-2"
      >
        <Image
          src={product.images[0]}
          alt={title}
          fill
          priority
          sizes="(max-width: 640px) 7rem, 14rem"
          className="object-contain"
        />
      </Link>

      <div>
        <p className="eyebrow mb-1.5">Where to begin</p>
        <h2 id="start-here" className="font-serif text-xl leading-snug text-ink sm:text-3xl">
          <Link href={href} className="transition-colors hover:text-gold">
            {title}
          </Link>
        </h2>
        <p className="mt-1.5 text-lg tabular-nums text-ink">{inr(product.price)}</p>
        {rating && (
          <Link href={`${href}#reviews`} className="mt-1 flex flex-wrap items-center gap-x-1.5 text-xs text-ink-dim hover:text-gold">
            <Stars
              rating={rating.average}
              label={`Rated ${rating.average.toFixed(1)} out of 5 from ${rating.total} reviews`}
            />
            <span className="tabular-nums">
              {rating.average.toFixed(1)} from {rating.total} reviews
            </span>
          </Link>
        )}
      </div>

      <div className="col-span-2 sm:col-span-1 sm:col-start-2">
        <p className="max-w-prose text-sm leading-relaxed text-ink-dim">
          {reason} {site.trackRecord}.
        </p>
        <ul className="mt-3 grid gap-x-6 gap-y-1.5 text-sm text-ink-dim sm:grid-cols-2">
          {proof.map((t) => (
            <li key={t} className="flex items-center gap-2">
              <CheckIcon className="size-4 shrink-0 text-gold" /> {t}
            </li>
          ))}
        </ul>
        <div className="mt-4 flex flex-wrap gap-3">
          <button
            onClick={() => add(product.id)}
            aria-label={`Add ${title} to cart`}
            className="btn btn-primary flex-1 px-4 sm:flex-none sm:px-8"
          >
            Add to cart
          </button>
          <Link href={href} className="btn btn-outline flex-1 px-4 sm:flex-none sm:px-8">
            See details
          </Link>
        </div>
      </div>
    </section>
  );
}
