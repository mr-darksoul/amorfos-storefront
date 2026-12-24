"use client";

import { useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import ProductCard from "./ProductCard";
import { CloseIcon } from "./icons";
import { categoryMeta } from "@/lib/products";
import { featuredOrder } from "@/lib/productOrder";
import { searchProducts } from "@/lib/productSearch";
import { useDialog } from "@/lib/useDialog";
import type { Category, Origin, Product } from "@/lib/types";
import type { RatingMap } from "@/lib/reviews";

type Sort = "featured" | "price-asc" | "price-desc";

const allCategories = Object.keys(categoryMeta) as Category[];
const allOrigins: Origin[] = ["Nepal", "Indonesia", "India", "Mixed"];
const budgets = [
  { id: "0-999", label: "Under ₹1,000" },
  { id: "1000-2999", label: "₹1,000 – 2,999" },
  { id: "3000-9999", label: "₹3,000 – 9,999" },
  { id: "10000-", label: "₹10,000 and above" },
];

interface ShopProps {
  products: Product[];
  ratings?: RatingMap;
}

/**
 * Every filter lives in the URL, so a filtered view can be shared and is still
 * there when a shopper opens a bead and comes back.
 */
export default function ShopClient(props: ShopProps) {
  return <ShopView {...props} query={useSearchParams().toString()} />;
}

/** Also rendered on the server (without filters) as the Suspense fallback in app/shop/page.tsx. */
export function ShopView({ products, ratings, query = "" }: ShopProps & { query?: string }) {
  const [sheetOpen, setSheetOpen] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);
  useDialog(sheetOpen, () => setSheetOpen(false), closeRef);

  const { category, origins, mukhiSel, budget, sort, search } = useMemo(() => {
    const params = new URLSearchParams(query);
    const list = (key: string) => (params.get(key) ?? "").split(",").filter(Boolean);
    const cat = params.get("category") as Category | null;
    const by = params.get("sort");
    return {
      category: (cat && allCategories.includes(cat) ? cat : "all") as Category | "all",
      origins: list("origin").filter((o): o is Origin => (allOrigins as string[]).includes(o)),
      mukhiSel: list("mukhi").map(Number).filter(Number.isFinite),
      budget: budgets.find((b) => b.id === params.get("price"))?.id ?? null,
      sort: (by === "price-asc" || by === "price-desc" ? by : "featured") as Sort,
      search: params.get("q")?.trim() ?? "",
    };
  }, [query]);

  /** Next keeps useSearchParams in step with replaceState, without a server round trip. */
  const setParam = (key: string, value: string | null) => {
    const params = new URLSearchParams(window.location.search);
    if (value) params.set(key, value);
    else params.delete(key);
    const qs = params.toString();
    window.history.replaceState(null, "", qs ? `?${qs}` : window.location.pathname);
  };
  const toggle = (key: string, current: (string | number)[], v: string | number) =>
    setParam(key, (current.includes(v) ? current.filter((x) => x !== v) : [...current, v]).join(","));
  const setCategory = (c: Category | "all") => setParam("category", c === "all" ? null : c);
  const clearAll = () => window.history.replaceState(null, "", window.location.pathname);

  const allMukhi = useMemo(
    () =>
      [...new Set(products.map((p) => p.mukhi).filter((m): m is number => m !== null))].sort(
        (a, b) => a - b,
      ),
    [products],
  );

  const filtered = useMemo(() => {
    const [min, max] = (budget ?? "0-").split("-").map((n) => (n ? Number(n) : Infinity));
    const list = (search ? searchProducts(products, search) : products).filter((p) => {
      if (category !== "all" && p.category !== category) return false;
      if (p.price < min || p.price > max) return false;
      if (origins.length) {
        // A Mixed combination matches Nepal/Indonesia/India when any of its
        // beads is from that origin — not just its top-level origin.
        const beadOrigins = p.beads?.map((b) => b.origin) ?? [];
        if (!origins.includes(p.origin) && !beadOrigins.some((o) => origins.includes(o))) return false;
      }
      if (mukhiSel.length && (p.mukhi === null || !mukhiSel.includes(p.mukhi))) return false;
      return true;
    });
    if (sort === "price-asc") return [...list].sort((a, b) => a.price - b.price);
    if (sort === "price-desc") return [...list].sort((a, b) => b.price - a.price);
    // Search results are already ranked by relevance.
    return search ? list : featuredOrder(list);
  }, [products, category, origins, mukhiSel, budget, sort, search]);

  const activeCount =
    origins.length + mukhiSel.length + (category !== "all" ? 1 : 0) + (budget ? 1 : 0);
  const pieces = `${filtered.length} ${filtered.length === 1 ? "piece" : "pieces"}`;

  const Filters = (
    <div className="space-y-7">
      <FilterGroup title="Form">
        <Pill active={category === "all"} onClick={() => setCategory("all")}>
          All
        </Pill>
        {allCategories.map((c) => (
          <Pill key={c} active={category === c} onClick={() => setCategory(c)}>
            {categoryMeta[c].plural}
          </Pill>
        ))}
      </FilterGroup>

      <FilterGroup title="Mukhi">
        {allMukhi.map((m) => (
          <Pill
            key={m}
            active={mukhiSel.includes(m)}
            onClick={() => toggle("mukhi", mukhiSel, m)}
            label={`${m} Mukhi`}
          >
            {m}
          </Pill>
        ))}
      </FilterGroup>

      <FilterGroup title="Price">
        {budgets.map((b) => (
          <Pill
            key={b.id}
            active={budget === b.id}
            onClick={() => setParam("price", budget === b.id ? null : b.id)}
          >
            {b.label}
          </Pill>
        ))}
      </FilterGroup>

      <FilterGroup title="Origin">
        {allOrigins.map((o) => (
          <Pill key={o} active={origins.includes(o)} onClick={() => toggle("origin", origins, o)}>
            {o}
          </Pill>
        ))}
      </FilterGroup>
    </div>
  );

  return (
    <div className="mx-auto max-w-7xl px-5 py-6 sm:px-8 md:py-12">
      {/* Page head */}
      <div className="mb-6 md:mb-10 md:border-b md:border-line md:pb-8">
        <h1 className="display text-4xl sm:text-5xl">
          {search
            ? `Results for “${search}”`
            : category === "all"
              ? "All Rudraksha"
              : categoryMeta[category].plural}
        </h1>
        <p className="mt-2 max-w-xl text-sm text-ink-dim md:mt-3">
          {category === "all"
            ? "Pendants, malas, combination pieces and loose beads — each one Lab Certified."
            : categoryMeta[category].blurb}
        </p>
      </div>

      <div className="flex flex-col gap-10 md:flex-row md:gap-12">
        {/* Desktop sidebar */}
        <aside className="hidden w-56 shrink-0 md:block" aria-label="Filters">
          {Filters}
        </aside>

        <div className="min-w-0 flex-1">
          {/* Toolbar */}
          <div className="mb-3 flex items-stretch gap-3 md:mb-6 md:items-center md:justify-between">
            <button
              onClick={() => setSheetOpen(true)}
              className="btn btn-outline min-h-11 flex-1 px-3 py-2 text-sm normal-case tracking-normal md:hidden"
            >
              Filter{activeCount > 0 ? ` (${activeCount})` : ""}
            </button>
            <p className="hidden text-sm text-ink-faint md:block">{pieces}</p>
            <label className="flex min-w-0 flex-1 items-center gap-2 text-sm md:flex-none">
              <span className="text-ink-faint max-md:sr-only">Sort</span>
              <select
                value={sort}
                onChange={(e) => setParam("sort", e.target.value === "featured" ? null : e.target.value)}
                className="h-11 w-full min-w-0 rounded-sm border border-line-strong bg-paper px-3 text-sm text-ink outline-none focus:border-gold"
              >
                <option value="featured">{search ? "Best match" : "Featured"}</option>
                <option value="price-asc">Price: low to high</option>
                <option value="price-desc">Price: high to low</option>
              </select>
            </label>
          </div>
          <div className="mb-5 flex min-h-6 items-center justify-between gap-4 text-sm md:mb-6 md:min-h-0">
            <p className="text-ink-faint md:hidden" role="status">
              {pieces}
            </p>
            {(activeCount > 0 || search) && (
              <button onClick={clearAll} className="text-gold underline underline-offset-4">
                {search ? "Clear search" : "Clear filters"}
              </button>
            )}
          </div>

          {filtered.length === 0 ? (
            <div className="py-16 text-center">
              <p className="font-serif text-2xl text-ink-dim">No pieces match these choices.</p>
              <button onClick={clearAll} className="btn btn-outline mt-6">
                Show all pieces
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-x-4 gap-y-8 sm:gap-x-5 sm:gap-y-10 lg:grid-cols-3">
              {filtered.map((p) => (
                <ProductCard key={p.id} product={p} ratings={ratings} />
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Mobile filter sheet */}
      <div
        inert={!sheetOpen}
        className={`fixed inset-0 z-[60] md:hidden ${sheetOpen ? "" : "pointer-events-none"}`}
      >
        <div
          className={`absolute inset-0 bg-dark/50 transition-opacity ${
            sheetOpen ? "opacity-100" : "opacity-0"
          }`}
          onClick={() => setSheetOpen(false)}
        />
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Filter pieces"
          className={`absolute inset-x-0 bottom-0 flex max-h-[85dvh] flex-col rounded-t-2xl bg-paper transition-transform duration-300 ${
            sheetOpen ? "translate-y-0" : "translate-y-full"
          }`}
        >
          <div className="flex items-center justify-between border-b border-line py-2 pl-5 pr-2.5">
            <h2 className="font-serif text-2xl">Filter</h2>
            <button
              ref={closeRef}
              onClick={() => setSheetOpen(false)}
              aria-label="Close filters"
              className="grid size-11 place-items-center text-ink-dim"
            >
              <CloseIcon className="size-6" />
            </button>
          </div>
          <div className="overflow-y-auto overscroll-contain px-5 py-6">{Filters}</div>
          <div className="flex gap-3 border-t border-line px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">
            {activeCount > 0 && (
              <button onClick={clearAll} className="btn btn-outline px-5">
                Clear
              </button>
            )}
            <button onClick={() => setSheetOpen(false)} className="btn btn-primary flex-1 px-4">
              Show {pieces}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function FilterGroup({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <fieldset>
      <legend className="mb-3 text-sm font-medium text-ink">{title}</legend>
      <div className="flex flex-wrap gap-2">{children}</div>
    </fieldset>
  );
}

function Pill({
  active,
  onClick,
  label,
  children,
}: {
  active: boolean;
  onClick: () => void;
  label?: string;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      aria-label={label}
      className={`min-h-11 min-w-11 rounded-full border px-4 text-sm transition-colors md:min-h-8 md:min-w-8 md:px-3 md:text-xs ${
        active
          ? "border-gold bg-gold text-paper"
          : "border-line-strong text-ink-dim hover:border-gold hover:text-ink"
      }`}
    >
      {children}
    </button>
  );
}
