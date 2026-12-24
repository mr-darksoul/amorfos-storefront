import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getAdminProducts } from "@/lib/adminProducts";
import { collections, getCollection } from "@/lib/collections";
import {
  mukhiCollections,
  getMukhiCollection,
  primaryProductsFor,
  combinationsFeaturing,
  mukhiMetaDescription,
  mukhiFaqs,
} from "@/lib/mukhiCollections";
import ProductCard from "@/components/ProductCard";
import StartHere from "@/components/StartHere";
import { getAllRatingSummaries } from "@/lib/reviews";
import Reveal from "@/components/Reveal";
import FaqList from "@/components/FaqList";
import { STARTER_IDS, featuredOrder, startHere, startHereReason } from "@/lib/productOrder";
import { site } from "@/lib/site";
import type { Product } from "@/lib/types";

export const revalidate = 60;

export function generateStaticParams() {
  return [...collections, ...mukhiCollections].map((c) => ({ slug: c.slug }));
}

/** Everything the page renders, resolved for either a form or a Mukhi collection. */
interface View {
  slug: string;
  title: string;
  h1: string;
  eyebrow: string;
  aka?: string;
  metaDescription: string;
  intro: string[];
  facts?: [string, string][];
  items: Product[];
  extra: { heading: string; items: Product[] } | null;
  faqs: { q: string; a: string }[];
  filterHref: string;
  guide?: { href: string; label: string };
  image?: string;
}

async function resolve(slug: string): Promise<View | null> {
  const form = getCollection(slug);
  const mukhi = form ? undefined : getMukhiCollection(slug);
  if (!form && !mukhi) return null;

  const all = await getAdminProducts();

  if (form) {
    const items = featuredOrder(all.filter((p) => p.category === form.category));
    return {
      slug: form.slug,
      title: form.title,
      h1: form.h1,
      eyebrow: form.eyebrow,
      metaDescription: form.metaDescription,
      intro: form.intro,
      items,
      extra: null,
      faqs: form.faqs,
      filterHref: `/shop?category=${form.category}`,
      image: form.image,
    };
  }

  const c = mukhi!;
  const items = primaryProductsFor(c, all);
  const combos = combinationsFeaturing(c, all);
  const forms = [...new Set(items.map((p) => p.categoryLabel))];
  const origins = [...new Set(items.map((p) => p.origin))];
  return {
    slug: c.slug,
    title: c.title,
    h1: c.label,
    eyebrow: "Shop by Mukhi",
    aka: c.aka,
    metaDescription: mukhiMetaDescription(c, items),
    intro: c.intro,
    facts: [
      ["Ruling deity", c.deity],
      ["Ruling planet", c.planet],
      ...(origins.length ? [["Origins", origins.join(" · ")] as [string, string]] : []),
      ...(forms.length ? [["Available as", forms.join(" · ")] as [string, string]] : []),
      ["Certification", "Lab Certified"],
    ],
    items,
    extra: combos.length
      ? { heading: `Combinations with ${c.label.replace(" Rudraksha", "")}`, items: combos }
      : null,
    faqs: mukhiFaqs(c, items),
    filterHref: "/shop",
    guide: c.journalSlug
      ? { href: `/journal/${c.journalSlug}`, label: `Read the ${c.label} guide` }
      : undefined,
    image: items.find((p) => p.images[0])?.images[0],
  };
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const v = await resolve(slug);
  if (!v) return { title: "Not found" };
  return {
    title: v.title,
    description: v.metaDescription,
    alternates: { canonical: `/collections/${v.slug}` },
    // An empty collection is thin content — don't let it be indexed until stocked.
    ...(v.items.length === 0 ? { robots: { index: false, follow: true } } : {}),
    openGraph: {
      title: `${v.h1} — ${site.name}`,
      description: v.metaDescription,
      url: `${site.url}/collections/${v.slug}`,
      ...(v.image ? { images: [{ url: v.image }] } : {}),
    },
  };
}

const abs = (u: string) => (/^https?:\/\//.test(u) ? u : `${site.url}${u}`);

export default async function CollectionPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const v = await resolve(slug);
  if (!v) notFound();

  const ratings = await getAllRatingSummaries();
  const url = `${site.url}/collections/${v.slug}`;
  const isMukhi = !!v.facts;
  // Form pages mix every mukhi, so they only suggest a piece when an everyday
  // starter is among them (pendants yes; malas would open on a ₹4,499 one).
  const pick = startHere(v.items);
  const first = pick && (isMukhi || STARTER_IDS.includes(pick.id)) ? pick : null;
  const rest = v.items.filter((p) => p.id !== first?.id);
  const listed = [...v.items, ...(v.extra?.items ?? [])];

  const jsonLd = [
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: site.url },
        {
          "@type": "ListItem",
          position: 2,
          name: isMukhi ? "Collections" : "Shop",
          item: isMukhi ? `${site.url}/collections` : `${site.url}/shop`,
        },
        { "@type": "ListItem", position: 3, name: v.h1, item: url },
      ],
    },
    {
      "@context": "https://schema.org",
      "@type": "CollectionPage",
      name: v.h1,
      description: v.metaDescription,
      url,
      isPartOf: { "@id": `${site.url}/#website` },
      ...(v.facts ? { about: { "@type": "Thing", name: v.h1, alternateName: v.aka } } : {}),
      mainEntity: {
        "@type": "ItemList",
        numberOfItems: listed.length,
        itemListElement: listed.map((p, i) => ({
          "@type": "ListItem",
          position: i + 1,
          url: `${site.url}/shop/${p.id}`,
          name: p.name,
          ...(p.images[0] ? { image: abs(p.images[0]) } : {}),
        })),
      },
    },
    {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: v.faqs.map((f) => ({
        "@type": "Question",
        name: f.q,
        acceptedAnswer: { "@type": "Answer", text: f.a },
      })),
    },
  ];

  const pill =
    "inline-flex min-h-11 items-center rounded-full border border-line-strong px-4 text-sm text-ink-dim transition-colors hover:border-line-strong hover:text-ink";

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      <div className="mx-auto flex max-w-7xl flex-col px-5 pb-12 pt-2 sm:px-8 md:py-10">
        {/* Breadcrumb */}
        <nav aria-label="Breadcrumb" className="mb-4 flex items-center gap-2 text-sm text-ink-faint md:mb-8">
          {isMukhi ? (
            <Link href="/collections" className="hover:text-gold-soft">Collections</Link>
          ) : (
            <Link href="/shop" className="hover:text-gold-soft">Shop</Link>
          )}
          <span>/</span>
          <span className="text-ink-dim">{v.h1}</span>
        </nav>

        {/* Page head */}
        <div className="mb-5">
          <h1 className="display text-4xl sm:text-5xl">{v.h1}</h1>
          {v.aka && (
            <p className="mt-1.5 font-serif text-lg italic text-ink-dim">Also called {v.aka}</p>
          )}
          <p className="mt-2 text-sm text-ink-faint">
            {v.items.length} {v.items.length === 1 ? "piece" : "pieces"}, each Lab Certified.{" "}
            <Link href={v.filterHref} className="text-gold underline max-md:mt-1 max-md:block max-md:w-fit underline-offset-4 hover:text-gold-deep">
              {isMukhi ? "Browse all Rudraksha" : "Filter by mukhi, price & origin"}
            </Link>
          </p>
        </div>

        {first && (
          <StartHere
            product={first}
            reason={startHereReason(first, v.items)}
            rating={first.mukhi ? ratings[first.mukhi] : null}
          />
        )}

        {/* Grid — on phones the pieces come before the background reading below. */}
        {v.items.length === 0 ? (
          <div className="py-16 text-center md:order-1">
            <p className="font-serif text-2xl text-ink-dim">Pieces coming soon.</p>
            <Link href="/shop" className="btn btn-outline mt-6">
              Browse all Rudraksha
            </Link>
          </div>
        ) : rest.length > 0 ? (
          <div className="md:order-1">
            {first && (
              <h2 className="mb-5 font-serif text-2xl text-ink">
                {isMukhi ? `More ${v.h1}` : `More ${v.h1.toLowerCase().replace("rudraksha", "Rudraksha")}`}
              </h2>
            )}
            <div className="grid grid-cols-2 gap-x-4 gap-y-8 sm:gap-x-5 sm:gap-y-10 lg:grid-cols-3">
              {rest.map((p) => (
                <ProductCard key={p.id} product={p} ratings={ratings} />
              ))}
            </div>
          </div>
        ) : null}

        {/* About this bead / form */}
        <div className="mt-12 grid gap-8 border-t border-line pt-8 md:mb-10 md:mt-0 md:grid-cols-[1.5fr_1fr] md:border-b md:border-t-0 md:pb-8 md:pt-0">
          <div className="max-w-2xl space-y-4 text-sm leading-relaxed text-ink-dim">
            <h2 className="font-serif text-2xl text-ink md:sr-only">About {v.h1}</h2>
            {v.intro.map((p) => (
              <p key={p}>{p}</p>
            ))}
            {v.guide && (
              <p>
                <Link href={v.guide.href} className="text-gold underline underline-offset-4 hover:text-gold-deep">
                  {v.guide.label}
                </Link>
              </p>
            )}
          </div>
          {v.facts && (
            <dl className="h-fit divide-y divide-line self-start rounded-sm border border-line text-sm">
              {v.facts.map(([k, val]) => (
                <div key={k} className="flex justify-between gap-4 px-4 py-3">
                  <dt className="text-ink-faint">{k}</dt>
                  <dd className="text-right text-ink">{val}</dd>
                </div>
              ))}
            </dl>
          )}
        </div>

        {v.extra && (
          <section className="mt-16 md:order-2 md:mt-20">
            <Reveal className="mb-8">
              <p className="eyebrow mb-3">Also in a set</p>
              <h2 className="display text-3xl sm:text-4xl">{v.extra.heading}</h2>
            </Reveal>
            <div className="grid grid-cols-2 gap-x-4 gap-y-8 sm:gap-x-5 sm:gap-y-10 lg:grid-cols-3">
              {v.extra.items.map((p) => (
                <ProductCard key={p.id} product={p} ratings={ratings} />
              ))}
            </div>
          </section>
        )}

        {/* FAQ — also emitted as FAQPage JSON-LD above */}
        <section className="mt-16 md:order-3 md:mt-24">
          <Reveal className="mb-8">
            <h2 className="display text-3xl sm:text-4xl">
              {isMukhi ? `${v.h1}, answered` : "Questions, answered"}
            </h2>
          </Reveal>
          <FaqList items={v.faqs} className="max-w-3xl" />
          <p className="mt-6 max-w-3xl text-xs leading-relaxed text-ink-faint">
            Rudraksha is worn on the recommendation of astrologers and pandits. We
            make no medical or miraculous claims.
          </p>
        </section>

        {/* Internal linking — every Mukhi and form page links to its siblings */}
        <section className="mt-16 space-y-8 md:order-4 md:mt-20">
          <div>
            <p className="eyebrow mb-4">Shop by Mukhi</p>
            <div className="flex flex-wrap gap-2">
              {mukhiCollections
                .filter((c) => c.slug !== v.slug)
                .map((c) => (
                  <Link key={c.slug} href={`/collections/${c.slug}`} className={pill}>
                    {c.label.replace(" Rudraksha", "")}
                  </Link>
                ))}
            </div>
          </div>
          <div>
            <p className="eyebrow mb-4">Shop by form</p>
            <div className="flex flex-wrap gap-2">
              {collections
                .filter((c) => c.slug !== v.slug)
                .map((c) => (
                  <Link key={c.slug} href={`/collections/${c.slug}`} className={pill}>
                    {c.h1}
                  </Link>
                ))}
              <Link href="/shop" className={pill}>
                All Rudraksha
              </Link>
            </div>
          </div>
        </section>
      </div>
    </>
  );
}
