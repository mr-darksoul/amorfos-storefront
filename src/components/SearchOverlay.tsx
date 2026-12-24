"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState } from "react";
import { useCart } from "@/context/CartContext";
import { displayName, inr } from "@/lib/format";
import { featuredOrder } from "@/lib/productOrder";
import { searchProducts } from "@/lib/productSearch";
import { useDialog } from "@/lib/useDialog";
import { waLink } from "@/lib/site";
import { CloseIcon, SearchIcon } from "./icons";

const MAX_RESULTS = 6;
const SUGGESTIONS = ["5 Mukhi", "7 Mukhi", "Gauri Shankar", "Mala", "Nepal"];

export default function SearchOverlay({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { catalogue } = useCart();
  const router = useRouter();
  const [query, setQuery] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  useDialog(open, onClose, inputRef);

  const typed = query.trim().length > 0;
  const results = useMemo(
    () => (typed ? searchProducts(catalogue, query) : featuredOrder(catalogue).slice(0, 4)),
    [catalogue, query, typed],
  );
  const allHref = `/shop?q=${encodeURIComponent(query.trim())}`;

  return (
    <div
      inert={!open}
      className={`fixed inset-0 z-[60] transition-opacity duration-200 ${
        open ? "opacity-100" : "pointer-events-none opacity-0"
      }`}
    >
      <div className="absolute inset-0 bg-dark/40 backdrop-blur-sm" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Search the store"
        className="absolute inset-x-0 top-0 flex max-h-dvh flex-col bg-paper shadow-soft"
      >
        <form
          role="search"
          className="mx-auto flex w-full max-w-3xl items-center gap-2 px-5 py-3 sm:px-8 sm:py-5"
          onSubmit={(e) => {
            e.preventDefault();
            if (!typed) return;
            onClose();
            router.push(allHref);
          }}
        >
          <SearchIcon className="size-5 shrink-0 text-ink-faint" />
          <input
            ref={inputRef}
            type="search"
            enterKeyHint="search"
            autoComplete="off"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by mukhi, deity or origin"
            aria-label="Search by mukhi, deity or origin"
            className="h-11 min-w-0 flex-1 bg-transparent px-1 text-base text-ink !outline-none placeholder:text-ink-faint [&::-webkit-search-cancel-button]:hidden"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close search"
            className="-mr-2.5 grid size-11 shrink-0 place-items-center text-ink-dim hover:text-ink"
          >
            <CloseIcon className="size-6" />
          </button>
        </form>

        <div className="overflow-y-auto border-t border-line">
          <div className="mx-auto max-w-3xl px-5 pb-8 pt-5 sm:px-8">
            {!typed && (
              <div className="mb-5 flex flex-wrap gap-2">
                {SUGGESTIONS.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => {
                      setQuery(s);
                      inputRef.current?.focus();
                    }}
                    className="min-h-10 rounded-full border border-line-strong px-4 text-sm text-ink-dim hover:border-gold hover:text-ink"
                  >
                    {s}
                  </button>
                ))}
              </div>
            )}

            <p role="status" className="mb-1 text-sm text-ink-faint">
              {!typed
                ? "Where most people begin"
                : catalogue.length === 0
                  ? "Loading the collection…"
                  : results.length > 0
                    ? `${results.length} ${results.length === 1 ? "piece" : "pieces"}`
                    : `No piece matches “${query.trim()}”.`}
            </p>

            {typed && catalogue.length > 0 && results.length === 0 ? (
              <p className="text-sm leading-relaxed text-ink-dim">
                Try a mukhi number, such as “5 mukhi”, or{" "}
                <a
                  href={waLink(`Hi Amorfos, I'm looking for: ${query.trim()}`)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-gold underline underline-offset-4"
                >
                  ask us on WhatsApp
                </a>
                .
              </p>
            ) : (
              <ul className="divide-y divide-line">
                {results.slice(0, MAX_RESULTS).map((p) => (
                  <li key={p.id}>
                    <Link
                      href={`/shop/${p.id}`}
                      onClick={onClose}
                      className="group flex items-center gap-4 py-3"
                    >
                      <span className="relative grid size-14 shrink-0 place-items-center overflow-hidden rounded-sm bg-white">
                        {p.images[0] ? (
                          <Image src={p.images[0]} alt="" fill sizes="56px" className="object-contain" />
                        ) : (
                          <span className="font-serif text-xl text-ink-faint">{p.mukhi ?? "✦"}</span>
                        )}
                      </span>
                      <span className="min-w-0 flex-1 font-serif text-lg leading-snug text-ink group-hover:text-gold">
                        {displayName(p)}
                      </span>
                      <span className="shrink-0 text-sm tabular-nums text-ink">{inr(p.price)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}

            {typed && results.length > MAX_RESULTS && (
              <Link href={allHref} onClick={onClose} className="btn btn-outline mt-4 w-full">
                See all {results.length} pieces
              </Link>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
