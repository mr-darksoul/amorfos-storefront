"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { formatCountdown, useOffer } from "@/context/OfferContext";
import { shippingHeadline } from "@/lib/promo";
import Logo from "./Logo";
import SearchOverlay from "./SearchOverlay";
import { BagIcon, CloseIcon, MenuIcon, SearchIcon } from "./icons";
import { useCart } from "@/context/CartContext";
import { useDialog } from "@/lib/useDialog";
import { waLink } from "@/lib/site";

const nav = [
  { href: "/shop", label: "Shop" },
  { href: "/collections/rudraksha-pendant", label: "Pendants" },
  { href: "/collections/rudraksha-mala", label: "Malas" },
  { href: "/journal", label: "Journal" },
  { href: "/about", label: "About" },
];

// The phone menu leads with the way most people shop: by the bead's faces.
const mukhiNumbers = Array.from({ length: 14 }, (_, i) => i + 1);
const menuMore = [
  { href: "/collections/gauri-shankar-rudraksha", label: "Gauri Shankar" },
  { href: "/collections/ganesh-rudraksha", label: "Ganesh" },
  { href: "/collections/rudraksha-combination", label: "Combinations" },
];

export default function Header() {
  const { count, open } = useCart();
  const offer = useOffer();
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const menuRef = useRef<HTMLElement>(null);
  useDialog(menuOpen, () => setMenuOpen(false), menuRef);
  const pathname = usePathname();

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => setMenuOpen(false), [pathname]);

  return (
    <>
      {/* Announcement bar */}
      <div className="border-b border-line bg-paper-raised px-4 py-2 text-center text-xs text-ink-dim md:text-[0.68rem] md:uppercase md:tracking-[0.2em]">
        {offer.open ? (
          <>
            Free shipping · <span className="font-medium text-gold">Extra {offer.discountPct}% off</span> if you pay online in{" "}
            <span className="font-medium tabular-nums text-ink">{formatCountdown(offer.secondsLeft)}</span>
          </>
        ) : (
          <>
            Lab Certified <span className="max-md:hidden">· 5,000+ beads delivered </span>· {shippingHeadline}
          </>
        )}
      </div>

      <header
        className={`sticky top-0 z-50 transition-all duration-500 ${
          scrolled
            ? "bg-paper/95 backdrop-blur-md border-b border-line py-1 md:py-2"
            : "bg-transparent py-1.5 md:py-4"
        }`}
      >
        <div className="mx-auto flex max-w-7xl items-center justify-between px-5 sm:px-8">
          {/* Mobile menu toggle */}
          <button
            onClick={() => setMenuOpen((v) => !v)}
            className="-ml-2.5 grid size-11 place-items-center text-ink md:hidden"
            aria-label={menuOpen ? "Close menu" : "Open menu"}
            aria-expanded={menuOpen}
          >
            {menuOpen ? <CloseIcon className="size-6" /> : <MenuIcon className="size-6" />}
          </button>

          {/* Left nav (desktop) */}
          <nav className="hidden md:flex items-center gap-8 flex-1">
            {nav.map((n) => (
              <Link
                key={n.label}
                href={n.href}
                className="text-[0.78rem] tracking-[0.18em] uppercase text-ink-dim hover:text-gold-soft transition-colors"
              >
                {n.label}
              </Link>
            ))}
          </nav>

          {/* Center logo */}
          <Logo
            width={scrolled ? 128 : 150}
            className="absolute left-1/2 -translate-x-1/2 transition-all max-md:[&_img]:!w-[7.75rem]"
          />

          {/* Search + cart */}
          <div className="-mr-2.5 flex flex-1 items-center justify-end">
            <button
              onClick={() => {
                setMenuOpen(false);
                setSearchOpen(true);
              }}
              className="grid size-11 place-items-center text-ink transition-colors hover:text-gold"
              aria-label="Search"
            >
              <SearchIcon className="size-6" />
            </button>
            <button
              onClick={open}
              className="relative grid size-11 place-items-center text-ink transition-colors hover:text-gold"
              aria-label={`Open cart, ${count} items`}
            >
              <BagIcon className="size-6" />
              {count > 0 && (
                <span className="absolute right-0.5 top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-gold px-1 text-[0.6rem] font-medium text-paper">
                  {count}
                </span>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Mobile drawer menu */}
      <div
        inert={!menuOpen}
        className={`fixed inset-0 z-40 md:hidden transition-opacity duration-300 ${
          menuOpen ? "opacity-100" : "pointer-events-none opacity-0"
        }`}
      >
        <div
          className="absolute inset-0 bg-dark/40 backdrop-blur-sm"
          onClick={() => setMenuOpen(false)}
        />
        <nav
          ref={menuRef}
          tabIndex={-1}
          aria-label="Menu"
          className={`absolute left-0 top-0 h-full w-[min(21rem,88vw)] overflow-y-auto border-r border-line bg-paper px-6 pb-10 pt-28 outline-none transition-transform duration-300 ${
            menuOpen ? "translate-x-0" : "-translate-x-full"
          }`}
        >
          <ul>
            {nav.map((n) => (
              <li key={n.label}>
                <Link
                  href={n.href}
                  onClick={() => setMenuOpen(false)}
                  className="flex min-h-12 items-center font-serif text-2xl text-ink hover:text-gold"
                >
                  {n.label === "Shop" ? "Shop all" : n.label}
                </Link>
              </li>
            ))}
          </ul>

          <h2 className="mb-3 mt-6 border-t border-line pt-6 text-sm text-ink-dim">Shop by mukhi</h2>
          <ul className="grid grid-cols-5 gap-2">
            {mukhiNumbers.map((n) => (
              <li key={n}>
                <Link
                  href={`/collections/${n}-mukhi-rudraksha`}
                  onClick={() => setMenuOpen(false)}
                  aria-label={`${n} Mukhi Rudraksha`}
                  className="grid h-11 place-items-center rounded-sm border border-line-strong font-serif text-xl text-ink hover:border-gold hover:text-gold"
                >
                  {n}
                </Link>
              </li>
            ))}
          </ul>
          <ul className="mt-2 flex flex-wrap gap-2">
            {menuMore.map((m) => (
              <li key={m.href}>
                <Link
                  href={m.href}
                  onClick={() => setMenuOpen(false)}
                  className="flex h-11 items-center rounded-sm border border-line-strong px-3.5 text-sm text-ink hover:border-gold hover:text-gold"
                >
                  {m.label}
                </Link>
              </li>
            ))}
          </ul>

          <ul className="mt-6 border-t border-line pt-4 text-sm text-ink-dim">
            <li>
              <Link href="/track" onClick={() => setMenuOpen(false)} className="flex min-h-11 items-center hover:text-gold">
                Track your order
              </Link>
            </li>
            <li>
              <a
                href={waLink("Hello Amorfos — I have a question about your Rudraksha.")}
                target="_blank"
                rel="noopener noreferrer"
                className="flex min-h-11 items-center hover:text-gold"
              >
                Ask us on WhatsApp
              </a>
            </li>
          </ul>
        </nav>
      </div>

      <SearchOverlay open={searchOpen} onClose={() => setSearchOpen(false)} />
    </>
  );
}
