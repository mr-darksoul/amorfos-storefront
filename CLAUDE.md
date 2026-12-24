# CLAUDE.md — Amorfos storefront

Guidance for Claude (and collaborators) working in this repo. Read this first.

## What Amorfos is

**Amorfos** is a Delhi-based D2C brand selling authentic, **Lab Certified**
Rudraksha — pendants, malas, combination pieces and loose beads, in
hand-finished silver. Founded by **Manav Bansal** (Rohini, Sector-1, Delhi).
Previously sold on Amazon/Flipkart; now going direct-to-consumer. Real business,
LIVE as of mid-2026. Brand WhatsApp: +91 83684 69332 · care@amorfos.in.

This `web/` directory is the production storefront.

## Brand style (current — source of truth is `src/app/globals.css`)

The aesthetic is **premium, spiritual, distinctly Indian but restrained** —
references are **Nicobar** and **Forest Essentials**. A dark theme was tried
early and rejected as "too dark"; the brand is now **light, warm and airy**.

**Palette** (`@theme` tokens in `globals.css`):
- `--color-paper` `#f6f1e7` — warm ivory, primary background (the page's light *ground*)
- `--color-paper-raised` `#efe7d5`, `--color-paper-soft` `#e7dcc6` — raised/inset surfaces
- `--color-ink` `#221b12` — primary text (espresso); `ink-dim` / `ink-faint` for secondary/tertiary
- `--color-gold` `#856122` — single deep antique-gold accent (`gold-deep` for hover; `gold-soft` is
  the same value; `gold-bright` only for text on dark chips). Deepened from `#97712f` with
  `ink-faint` so small text reaches 4.5:1 on paper and paper-raised.
- `--color-rudra` `#7a4326` — rudraksha brown
- `--color-dark` / `--color-cream` — only for chips/gradients that sit over product photography
  (dark ground / light text respectively)

Naming is intuitive: **paper = light ground, ink = dark text**. Utility classes
follow (`bg-paper`, `text-ink`, `border-paper-soft`, …).

**Type:** Cormorant Garamond (`--font-serif`, headings/display) + Inter
(`--font-sans`, body). Helpers: `.display`, `.eyebrow` (uppercase, wide-tracked,
gold), `.font-serif`.

**Components/effects:** `.btn` / `.btn-primary` (gold) / `.btn-outline`;
`.reveal` scroll-in animation; `.grain` subtle film-grain overlay.

**Logo:** dark calligraphic artwork used directly on the light page —
`public/brand/logo-dark.png` via `src/components/Logo.tsx`. No CSS inversion.

**Product photography:** Amazon-style — full product, centered, on white,
fit-to-image (never cropped into rectangles).

Keep changes light/airy. Do not reintroduce a dark theme.

## Copy rules (baked in — do not violate)

- Say **"Lab Certified"** only — never name a specific lab.
- The certificate records **mukhi and origin**. In a **combination** every bead is tested individually but
  the finished piece has **one certificate card**: never write "each bead individually certified"
  (Manav, 2026-12-24).
- **No medical or miraculous claims.** Frame as "worn on the recommendation of
  astrologers and pandits."
- 7-day returns on unused, sealed products.
- Free shipping above ₹999 (`site.freeShippingThreshold`); flat **₹79** below it
  (`SHIPPING_FLAT` in `lib/promo.ts`) — **except while the limited-time offer is on**.
- **Limited-time offer (live since 2026-11-28, `lib/promo.ts`, one `enabled` switch):** free
  shipping on every order + **11% off if the order is placed within 11 minutes** of the visitor's
  first page **and pays online** (COD orders never get it; Manav, 2026-12-24). The window is real, not decorative: `/api/offer` signs the start time into an
  httpOnly `amf_offer` cookie (`lib/offerToken.ts`, 30-day life so an expired window never
  restarts), `api/create-order` re-verifies it (60 s grace) and prices with `discountFor` /
  `shippingFor`. India's CCPA dark-pattern guidelines ban false urgency — never make the timer
  reset. UI: countdown in the Header announcement bar, `OfferPriceNote` under the PDP price, cart
  drawer and checkout totals (`context/OfferContext.tsx`). `orders.discount` (migration 013);
  `amount = subtotal − discount + shipping`; invoice, confirmation email, admin orders and
  Shiprocket (net `sub_total` only: it subtracts `total_discount` itself, so sending both double-counts) all show it. **Switching it off:**
  `enabled: false` + deploy, AND put Merchant Center's India shipping policy back to ₹79 under ₹999.

## Stack

- **Next.js 15** (App Router) + **TypeScript** + **Tailwind CSS v4**
- **Checkout:** dedicated `/checkout` page collects customer info (name, phone,
  email, full address — all required, validated client + server via
  `lib/validateCustomer.ts`), then opens the Razorpay modal via `lib/useCheckout.ts`.
  "Buy it now" on a product routes straight here.
- **Payments:** Razorpay (live keys) — order created server-side (`api/create-order`,
  amount recomputed from catalogue + shipping so a tampered client price can't change the
  charge), HMAC SHA-256 signature verified (`api/verify-payment`). If keys are
  missing/placeholder, both routes return `503` and checkout is disabled.
  **Razorpay webhook** (`api/webhooks/razorpay`, events `order.paid` + `payment.captured`,
  secret `RAZORPAY_WEBHOOK_SECRET`) completes paid orders server-side when the browser never
  calls verify-payment (tab closed/reloaded after a UPI app). Both paths go through
  `lib/paidOrder.ts`: `markOrderPaid` atomically flips pending/failed → paid, and only the
  winner runs `runPostPaymentWork` (CAPI, stock, review token, email/WhatsApp, Shiprocket).
  Browser details for CAPI are stored on the order at checkout (`orders.client_context`,
  migration 008) so webhook-completed orders still match well in Meta.
- **Cash on delivery** (`lib/cod.ts`: `enabled`, ₹499–3,000 on cart subtotal; needs migration 014):
  full COD, no advance or fee. `create-order` with `paymentMethod: "cod"` → `lib/codOrder.ts` saves a
  `cod_pending` order (reference `COD-XXXXXXXX` in `razorpay_order_id`) and emails the customer and
  care@. **Nothing ships until it is confirmed** in `/admin/orders` (`api/admin/orders/[id]/cod`),
  which sets `cod_confirmed` and runs `runPostPaymentWork`. The delivery webhook (or the admin
  buttons) then moves it to `paid` on delivery, so **COD counts as revenue only once delivered**, or
  `cancelled` if refused. One open COD order per phone (unique index); none after a refusal.
  Shiprocket gets `payment_method: COD` with `sub_total` = the exact cash to collect. Browser
  Purchase tags fire when the order is placed; Meta CAPI fires on confirmation (same event id).
- **Cart:** React Context + `localStorage` (`context/CartContext.tsx`). No Redux.
- **Database:** **Supabase** (`lib/supabase.ts`, server-only `SUPABASE_SERVICE_ROLE_KEY`).
  Seven tables: `orders`, `products`, `articles`, `reviews`, `review_tokens`,
  `subscribers`, `abandoned_cart`. All have RLS enabled (service-role only). When
  Supabase is unconfigured, products fall back to the hardcoded `products.ts`; the
  journal and reviews render empty.
- **Fulfillment:** Shiprocket (`lib/shiprocket.ts`) — JWT token cached module-level;
  `api/verify-payment` auto-syncs paid orders using Next 15 `after()` (keeps the
  serverless function alive post-response so the sync completes; plain fire-and-forget
  is killed by Vercel before the first `await`). Sync creates a Shiprocket order +
  assigns AWB + requests pickup + generates label, then writes `shiprocket_*` cols +
  sets `fulfillment_status = 'synced'`. Admin "Ready to Ship" (`api/admin/orders/[id]/ship`)
  requires `shiprocket_shipment_id` to exist first.
- **Notifications:** `lib/notify.ts` — order-confirmation email (GoDaddy SMTP/nodemailer)
  + WhatsApp Cloud API (**code only — not connected**, see Status). Each send's outcome is
  logged: `[post-payment] confirmation email sent/FAILED for <order id>`; a failed
  confirmation email also sends an ops alert to care@. Vercel keeps runtime logs only
  briefly, so the care@ alert is the durable record. Confirmation email includes a "Leave a Review" button when a
  review token was generated. Shipping-status updates via webhook at
  `/api/webhooks/delivery-status` (not `/shiprocket` — Shiprocket blocks URLs containing
  "shiprocket"/"sr"/"kr"). It maps RTO/return → `returned`, cancel → `cancelled`,
  undelivered/lost → `delivery_issue` (checked before "delivered", which those strings
  contain); delivered/returned/cancelled are terminal. Customer messages go out via
  `after()` and only for processing/shipped/out_for_delivery/delivered.
- **Newsletter lead-magnet (double opt-in):** `NewsletterForm` (footer + lead modal) →
  `POST /api/subscribe` (rate-limited 5/hr/IP). A new signup is stored **unconfirmed**
  with a single-use `confirm_token` and emailed only a lightweight confirmation link
  (`sendConfirmationEmail`, no attachment) — sent via `after()`, new-insert only so a
  re-signup never re-mails an existing subscriber. Clicking the link hits
  `GET /api/subscribe/confirm?token=…`, which validates the token (7-day expiry), flips
  `confirmed = true` and burns the token (race-guarded against double-click), then sends
  the 5 MB guide PDF (`sendLeadMagnetEmail`) via `after()` and redirects to
  `/newsletter/confirmed?state=…` (confirmed | already | expired | invalid). **Why this
  shape:** the PDF is never sent until a human clicks a link in that inbox, so a
  competitor flooding the form with fake/random addresses can't trigger a PDF send and
  can't pollute the confirmed list (unconfirmed junk rows are pruned with
  `DELETE FROM subscribers WHERE confirmed = false AND created_at < now() - interval '30 days'`).
  The PDF lives outside `/public` (so it isn't hotlinkable) and is bundled into the
  subscribe/confirm functions via `outputFileTracingIncludes` in `next.config.mjs`.
- **Reviews:** `lib/reviews.ts` — keyed by `mukhi` integer so all variants (mala/bead/pendant)
  of the same mukhi share reviews. `getAllRatingSummaries()` runs one query and aggregates
  in JS — single DB call for shop/collections pages. Reviews have `status = pending | approved`.
  - **Star ratings** shown on product cards (shop, collections, homepage bestsellers) and inline
    below the `<h1>` on product detail pages (clickable → `#reviews` anchor). `aggregateRating`
    JSON-LD emitted for Google rich snippets.
  - **ReviewSection** (`components/ReviewSection.tsx`) — paginated approved reviews, distribution
    bars, Verified Purchase badge. Returns null when no reviews.
  - **Option A — open form** (`components/ReviewForm.tsx`): any visitor submits name/rating/title/body
    on the product page → `POST /api/reviews` (rate-limited 3/hr/IP) → `status=pending, verified=false`.
  - **Option B — post-purchase verified** (`app/reviews/[token]/page.tsx`): after payment,
    `verify-payment` generates a `review_tokens` row (60-day expiry, one token per order, tracks
    which mukhi have been reviewed). Token URL inserted into confirmation email. Customer clicks →
    `/reviews/[token]` page → `POST /api/reviews/[token]` → `status=pending, verified=true`.
  - **Admin moderation** (`/admin/reviews`): lists all pending reviews with Approve / Reject.
    Approve sets `status=approved` (goes live). Reject deletes the row.
  - **Seeded data:** 38 Amazon reviews imported (scrapped 2026-06-28) for mukhi 4, 6, 7, 9, 11, 12, 13
    — all `status=approved, source=amazon`. Hidden 25 Nov, **shown again from 2026-11-28**
    at Manav's call, always labelled: badge "Verified Amazon purchase" + a note that they come from
    the earlier Amazon store. They are excluded from Product JSON-LD `aggregateRating` (`ownReviews`
    in `lib/reviews.ts`) because Google requires ratings collected on the site itself. Amorfos no
    longer sells on any marketplace; `site.trackRecord` ("5,000+ beads delivered since 2018") stays.
  - **Shopper-facing titles:** `displayName()` in `lib/format.ts` renders clean titles
    ("6 Mukhi Nepali Rudraksha Pendant") on cards, PDP h1, cart and checkout; the stored
    keyword-heavy `name` still feeds meta titles, the Merchant feed, orders and invoices.
    No MRP strike-through or "% off" badge is shown anywhere (premium, one honest price).
  - **Admin auth note:** `/admin/*` is protected entirely by `middleware.ts`. Admin sub-pages must NOT
    re-implement their own auth check — the middleware already handles it.
- **Admin:** `/admin` (cookie/HMAC gate via `ADMIN_PASSWORD` + `middleware.ts`, fails
  closed) → product CRUD (`/admin/products`), orders view with Ship action + PDF invoice
  download (`/admin/orders`), Journal CRUD (`/admin/journal` — list/edit/publish/unpublish/
  delete drafts), Reviews moderation (`/admin/reviews`). Product data layer `lib/adminProducts.ts`;
  journal data layer `lib/articles.ts`. Image uploads go to **Vercel Blob** (`BLOB_READ_WRITE_TOKEN`);
  without the token uploads return `503`.
  - **AI listing copy:** the product form has a "✨ Generate copy" button (+ per-field ✨
    buttons) that POST to `api/admin/generate-content` → `lib/productContent.ts` (raw fetch
    to the Anthropic API, `PRODUCT_CONTENT_MODEL` env, default `claude-opus-4-8`). It writes
    tagline / description / benefits / per-bead notes; **deity + planet are NOT invented** —
    they come from the canonical `mukhi → {deity, planet}` table in `lib/mukhi.ts` (also
    auto-filled on mukhi change) and are passed to the model as ground truth. Generated copy
    is scanned with the shared `scanBannedPhrases` (from `lib/articleGenerator.ts`); a hit
    returns `422`. No key → `503`. Generation only *proposes* copy; nothing saves until the
    admin submits the form.
- **Founder dashboard (`/admin/dashboard`, the admin landing page):** live KPIs that refresh
  every 15s — on-site-now, unique visitors, sessions, session length, bounce, traffic sources
  (channel / campaign / referrer), purchase funnel, landing pages, product views→carts→sales,
  abandoned checkouts (WhatsApp/email links), email list + CSV export
  (`api/admin/email-list?list=subscribers|customers`), devices/locations, ops alerts.
  Data comes from **first-party tracking**: `components/SiteTracker.tsx` + `lib/siteTracker.ts`
  (visitor UUID in localStorage, 30-min sessions, 15s heartbeat while active) → public
  `POST /api/collect` (drops bots, admin-cookie holders; classifies channel via
  `lib/trafficSource.ts`, geo from Vercel headers) → `track_hit` RPC into `analytics_sessions`
  / `analytics_events` (migration 011). Cart/checkout/lead events piggyback on the existing
  `lib/analytics.ts` helpers. Orders are attributed to a visit via `amf_sid` cookie →
  `orders.client_context.analyticsSid`. Reporting is two SQL functions,
  `analytics_dashboard(from, to, bucket)` and `analytics_overview(today)`, wrapped by
  `lib/dashboard.ts` (IST ranges + previous-period deltas). Orders under ₹100 are treated as
  tests (`TEST_ORDER_MAX`). A browser that opens /admin (or any URL with `?notrack=1`) is
  never tracked again.
  **v2 (migration 012):** month-to-date vs a revenue goal (`admin_settings`,
  `api/admin/settings`); hand-entered **ad spend** per day/channel (`marketing_spend`,
  `api/admin/spend` — channel names match traffic channels) → ROAS, cost per order/visit,
  revenue-vs-spend chart, spend/ROAS per channel; **visit journeys** (`analytics_visits` RPC,
  `api/admin/visits` — page-by-page timeline per visit, filterable; live visitors and abandoned
  checkouts link to theirs); keywords (`utm_term`), exit pages, busiest hours, product flags
  (no photos / views-no-carts), reminder recovery rate; rule-based **"Worth a look" insights**
  (`lib/insights.ts`, shared with the email). **Daily summary email** (`lib/dailyReport.ts`):
  cron `api/cron/daily-report` 03:30 UTC (9 AM IST) sends yesterday's summary to
  `DAILY_REPORT_TO` — a no-op while that env var is unset; `GET api/admin/daily-report`
  previews it, `POST` sends now. `analytics_overview` now takes `p_month_start` (the old
  2-arg overload is kept only for rollout and can be dropped).
- **Journal (SEO content engine):** `/journal` hub + `/journal/[slug]` article pages.
  Data stored in Supabase `articles` table (`status = draft | published`). Article body
  is typed blocks (paragraph/heading/list/quote) — no raw HTML. Each page emits
  Article + BreadcrumbList + FAQPage JSON-LD. `revalidate = 60`.
- **Instagram posting (API):** `/admin/instagram` queues posts (single image, carousel
  2–10, reel by public video URL) into Supabase `instagram_posts` (migration 009); a daily
  Vercel Cron at **13:30 UTC (7 PM IST)** → `api/cron/instagram-publish` publishes **one**
  due post per run ("Publish now" in admin for more). Uploads are re-encoded in the browser
  to IG-safe JPEG (≤1440px wide, white-padded into 4:5–1.91:1). Captions run through
  `scanBannedPhrases`. Logic in `lib/instagram.ts` — **Instagram API with Unified login**
  (Facebook Login for Business; new Meta apps cannot use plain "Instagram login"), host
  `graph.facebook.com` v27.0. Meta app "Amorfos Social" (owned by the Amorfos business
  portfolio) has a login *configuration* with a never-expiring system-user token, asset =
  Instagram account only (no ad accounts). Connect flow: admin `api/admin/instagram/connect`
  sets a one-time state cookie → Facebook dialog → **public** `api/instagram/callback`
  (state cookie authenticates it, because the admin cookie is `SameSite=Strict` and isn't
  sent on the cross-site return; it hands back via a same-origin HTML hop for the same
  reason) → token + IG account id (`/me/assigned_instagram_accounts`) stored in
  `social_tokens`. Env: `INSTAGRAM_APP_ID`, `INSTAGRAM_APP_SECRET`, `INSTAGRAM_CONFIG_ID`,
  `INSTAGRAM_USERNAME`. App is in Development mode; @amorfos.in is an Instagram Tester.
  **Link system** (migration 010): Instagram links in captions/comments aren't clickable, so each
  queued post gets a **feed number** (`feed_no`, "No. 07") and an optional site `link_url`
  (amorfos.in paths only, `normalizeLinkPath`). On queue, a "No. 07 · <label> at amorfos.in/ig"
  line is inserted above the hashtags; on publish, the link is posted as the **first comment**
  (`postFirstComment` — runs after the post is marked published and never fails it). The public
  **`/ig`** page ("From the feed", noindex) is the bio link: published posts by number, each tile →
  its link with UTMs (`utm_source=instagram&utm_medium=social&utm_campaign=ig_feed&utm_content=noNN`).
  Admin can edit a post's link and add the link comment to an already-published post.
- **Content automation:** `vercel.json` schedules a daily Vercel Cron at **04:00 UTC
  (9:30 AM IST)** → hits `api/cron/content-draft` → reads `scripts/content-calendar.json`
  → generates next article via Claude API (`ANTHROPIC_API_KEY`) → validates compliance
  (banned-phrase check) → inserts as draft. Nothing auto-publishes — Manav reviews at
  `/admin/journal`. Generator logic shared in `lib/articleGenerator.ts`. Local equivalent:
  `npm run content:draft`. Content calendar has 30 entries (~8 consumed as of
  2026-07-06 — top up from `docs/content-marketing-strategy.md` §4–5 before they
  run out).
- **Deploy target:** Vercel (project `web`, org `manavmba24-1516`) — **Root Directory = `web`**.
  GitHub→Vercel auto-deploy is **not** wired; deploy manually: `vercel --prod --yes` from `/web`.
  A normal prod build is ~1 min. The plan is **Hobby = 1 concurrent build**, so a deploy
  that wedges (e.g. stuck in "Deploying outputs" for many minutes — a Vercel-side stall, not
  a code issue) blocks the slot and queues any retry behind it. Remedy: free the slot by
  removing the stuck deployment, then redeploy —
  `vercel ls web --prod` (find the `● Building` one) → `vercel rm <that-url> --yes` → `vercel --prod --yes`.

> Middleware **fails closed** (`src/middleware.ts`): a request is authorized only
> when `ADMIN_PASSWORD` is set **and** the cookie carries the matching HMAC token.
> If the password is unset, every protected admin route is denied — pages redirect
> to `/admin/login`, APIs return `503`; an unauthenticated API call returns `401`.

## Project map

```
web/src/
├─ app/
│  ├─ page.tsx              Homepage (hero, bestsellers, editorial)
│  ├─ shop/page.tsx         Catalogue (filters + sort via ShopClient)
│  ├─ shop/[id]/page.tsx    Product detail (+ Product JSON-LD)
│  ├─ collections/ · collections/[slug]/   Category landing pages (SEO)
│  ├─ checkout/             Customer-info form → Razorpay modal
│  ├─ thank-you/            Post-payment confirmation
│  ├─ track/                Public order tracking page
│  ├─ about/ · policies/ · privacy-policy/ · terms/   Brand + legal
│  ├─ journal/page.tsx       Journal hub (published articles, grouped by cluster)
│  ├─ journal/[slug]/       Article page (JSON-LD, revalidate 60)
│  ├─ admin/                Gated: products CRUD + orders view + journal CRUD + reviews
│  ├─ admin/reviews/        Pending reviews moderation (approve / reject)
│  ├─ reviews/[token]/      Post-purchase verified review page (public, token-gated)
│  ├─ newsletter/confirmed/ Double opt-in landing (confirmed|already|expired|invalid)
│  ├─ api/create-order/ · api/verify-payment/          Razorpay (server)
│  ├─ api/track/                                       Shiprocket tracking (server)
│  ├─ api/admin/{login,logout,products,upload}/        Admin API
│  ├─ api/admin/journal/[slug]/publish/                Publish/unpublish gate
│  ├─ api/admin/orders/[id]/ship/                      Assign AWB + pickup + label
│  ├─ api/admin/reviews/                               GET pending reviews
│  ├─ api/admin/reviews/[id]/                          PATCH approve | reject
│  ├─ api/reviews/                                     POST open review submission
│  ├─ api/reviews/[token]/                             GET token info · POST verified review
│  ├─ api/subscribe/ · api/subscribe/confirm/          Newsletter double opt-in (lead-magnet)
│  ├─ api/cron/content-draft/                          Vercel Cron endpoint (CRON_SECRET)
│  ├─ api/webhooks/delivery-status/                    Shiprocket status webhook
│  ├─ api/webhooks/razorpay/                           Razorpay payment webhook (order.paid)
│  ├─ sitemap.ts · robots.ts · llms.txt/ · llms-full.txt/   SEO + AEO (live data)
│  └─ globals.css           ← brand design tokens (source of truth)
├─ components/              Header, Footer, CartDrawer, ProductCard,
│                          ProductGallery, ProductPurchase, ShopClient, ArticleCard,
│                          ReviewSection, ReviewForm, …
├─ context/CartContext.tsx  Cart state + localStorage persistence
│  (ProductGallery is responsive to image count: the product page grid uses
│   `grid-cols-1` on mobile and the thumbnail strip scrolls horizontally below `sm`,
│   so products with many images don't overflow the viewport — keep both when editing.)
├─ middleware.ts            Admin cookie/HMAC gate (fails closed)
├─ instrumentation.ts       Node localStorage shim (see gotcha)
└─ lib/                     products, collections, site, format, types,
                           useCheckout, supabase, adminProducts, articles,
                           articleGenerator, validateCustomer,
                           shiprocket, notify, invoice, reviews, ratelimit
```

**AI / LLM discovery:** `/llms.txt` and `/llms-full.txt` are **route handlers generated from
live data** (`lib/llmsText.ts`, revalidate 1h) — brand brief, per-Mukhi prices, every live
product, homepage FAQs, Journal index. Don't re-add static copies in `public/` (they'd conflict
with the routes and go stale — the old ones quoted prices a year out of date).

**SEO / AEO (see `docs/seo-aeo-plan.md`):**
- **Per-Mukhi landing pages** `/collections/<n>-mukhi-rudraksha` (1–14, `gauri-shankar-rudraksha`,
  `ganesh-rudraksha`) are defined in `lib/mukhiCollections.ts` and served by the same
  `collections/[slug]` route as the form collections. FAQs include live price ranges.
- **Retired product ids** (in `products.ts` but not live in Supabase) **308** to their Mukhi page
  (else their form collection) — `getAdminProduct` no longer falls back to the static file when
  the row is missing, only when Supabase errors.
- Sitewide Organization/OnlineStore + WebSite JSON-LD in `layout.tsx` (`@id` `#organization` /
  `#website`) — reference it, don't duplicate it. **No canonical in the root layout** (it was
  inherited by pages that forgot theirs); every indexable page sets its own.
- Sitemap reads the **live** catalogue; empty collections are excluded and noindexed.
- Homepage FAQs live in `lib/homeFaqs.ts` (shared with llms-full).
- Shipping wording comes only from `lib/promo.ts` (`shippingHeadline` / `shippingClause` / `shippingPolicy`).
- Mukhi pages and the pendant page open with one suggested piece (`StartHere.tsx`, `startHere()`).

## Editing the catalogue

All products live in **`src/lib/products.ts`** — one typed object each (price,
MRP, mukhi, origin, deity, planet, benefits, images). The shop, filters, product
pages, sitemap and related-products all derive from it. Source assets (logo,
photos, `Pendant Catalogue/`, `ASINS_updated.csv` of Amazon prices) live in the
repo root one level up (`../`).

- **Combinations** may set an optional `beads: { mukhi, origin, note }[]` — one entry
  per bead (any number). The PDP renders a "Bead composition" table from it, and the
  admin form has a repeatable bead editor. `Origin` includes **`"Mixed"`**: when a
  combination's beads span >1 origin the top-level origin should be `"Mixed"` (the admin
  form auto-derives this from the beads). The shop origin filter matches a Mixed
  combination under any of its beads' origins (`ShopClient.tsx`).
- **`deity` / `planet` are factual per-mukhi**, not free text — the canonical map lives
  in `lib/mukhi.ts` (`MUKHI_META`, 1–16 + Gauri Shankar) and is the source of truth. The
  admin form auto-fills them on mukhi change; the AI generator injects them as ground
  truth. Keep the exact wording (e.g. `"Jupiter (Guru)"`) if you edit the map.

> **Live data caveat:** the storefront reads products from **Supabase** in production;
> `products.ts` is only the fallback when Supabase is unconfigured. Editing `products.ts`
> alone will NOT change the live site — re-seed (`npm run seed`) or edit via `/admin/products`.
> New optional fields like `beads` won't appear live until the Supabase row carries them.

## Gotcha — Node 22+ `localStorage`

Node 22+/25 exposes a non-functional global `localStorage` that crashes SSR for
libraries that feature-detect it. Handled two ways, no action needed:
`src/instrumentation.ts` strips the broken global on boot, and the `dev` script
passes `--no-experimental-webstorage`.

## Status (as of 2026-06-28) — LIVE

**https://amorfos.in** is live and processing real orders.

All env vars are set in Vercel production:
- **Supabase** project `amorfos` (ap-south-1 / Mumbai, ref `qxdgqebjbwzwionwfnmg`) —
  confirmed active. `supabase/migrations/`: 001 (shiprocket cols), 002 (RLS + stock),
  003 (articles), 004 (subscribers), 005 (abandoned_cart), 006 (subscriber double opt-in
  — `confirmed`/`confirm_token`/`confirmed_at`) all applied. The `reviews` + `review_tokens`
  tables were applied directly via the Supabase MCP (no numbered file).
- **Razorpay live keys** — smoke-tested + multiple real payments processed.
- **Shiprocket** (`care@amorfos.in`, company 599101) — end-to-end fulfillment confirmed.
- **SMTP** (GoDaddy) — configured; order/shipping/cart emails go out.
- **WhatsApp Cloud API — NOT set up** (checked 2026-11-30). `WHATSAPP_TOKEN` and
  `WHATSAPP_PHONE_NUMBER_ID` are empty locally and absent in Vercel, and the template
  names were only copied from `.env.example` (never confirmed to exist in Meta). So no
  customer has ever received an automated WhatsApp (order, shipping or cart reminder);
  `sendWhatsApp` skips silently. Manav plans to set it up later: WhatsApp Business account
  + number (check Meta "coexistence" if reusing +91 83684 69332), approved templates,
  permanent token → add both vars in Vercel production and redeploy.
- `ADMIN_PASSWORD`, `ANTHROPIC_API_KEY`, `CRON_SECRET` all set.
- **Vercel Blob** (product image uploads) — store `amorfos-images` (public, BOM1)
  connected to the project 2026-06-28; `BLOB_READ_WRITE_TOKEN` injected for
  **Production** only. Pull locally with
  `vercel env pull .env.local --environment=production`.

**Shiprocket webhook** at `https://amorfos.in/api/webhooks/delivery-status`
(Auth: `x-api-key` = `SHIPROCKET_WEBHOOK_TOKEN`). Do not rename this path.

**Reviews system** (live as of 2026-06-28):
- 38 seed reviews from Amazon for 7 mukhi types (4, 6, 7, 9, 11, 12, 13) — `status=approved`
- Star ratings visible on product cards, collection pages, homepage bestsellers, and product detail
- Open form (Option A) on every product page → pending, admin approves at `/admin/reviews`
- Post-purchase token (Option B) generated in `verify-payment` → emailed in confirmation → 60-day link
- Review tokens are per-order, track which mukhi the customer has already reviewed, expire after 60 days

**Journal content pipeline:**
- Vercel Cron fires daily at 04:00 UTC (9:30 AM IST) → `api/cron/content-draft`
- Drafts land at `/admin/journal` — Manav reviews and publishes manually
- Content calendar: `scripts/content-calendar.json` (30 entries; ~8 consumed as
  of 2026-07-06 — see `docs/content-marketing-strategy.md` §4–5 to add more)
- Google Search Console: verified (manav.mba24@gmail.com), sitemap submitted 2026-06-28

**Storefront UX conventions:**
- `.btn*` and the default border colour live in CSS layers, so utilities on the same element win.
- `Reveal` renders visible HTML and only hides content still below the fold after mount: never gate
  above-the-fold content on JavaScript.
- Shop filters, sort and search (`?q=`) live in the URL (`ShopClient.tsx`), so Back keeps them.
  Default order is `featuredOrder` (`lib/productOrder.ts`): photographed pieces, then `STARTER_IDS`.
- Search: `SearchOverlay.tsx` + `lib/productSearch.ts` (understands "panch mukhi", deity, origin).
- Drawers and sheets use `useDialog` + `inert`. "Buy it now" adds with `openDrawer: false`, because an
  open cart drawer covers `/checkout`.
- Collection pages show pieces before the long intro on phones (CSS order puts it back on desktop).

**Remaining gaps:**
- **~107 of 181 products have no images** — render placeholder glyphs. Add photos
  before promoting widely. (Manav is sourcing photos as of 2026-07-06.)
- No social links in the footer (no handles configured yet).

**Closed gaps (2026-07-06 review fixes):**
- Analytics ARE implemented: `components/Analytics.tsx` (browser pixels) +
  `lib/metaCapi.ts` (server-side Meta CAPI, deduped via `event_id` on /thank-you).
- Abandoned-cart recovery IS implemented: `api/cron/abandoned-cart` (daily 09:00
  UTC cron, WhatsApp + email nudge, once per cart via `recovery_sent_at`). Only the
  email actually sends until WhatsApp is set up.
- Failed Shiprocket sync now sets `fulfillment_status = 'failed'`, emails an ops
  alert to care@, and `/admin/orders` has a **Retry sync** button
  (`api/admin/orders/[id]/retry-sync`). The Shiprocket JWT cache invalidates on
  401/403.
- Sensitive endpoints (admin login, track, subscribe, reviews) use a
  distributed rate limiter: `rateLimitGlobal` in `lib/ratelimit.ts` backed by
  the `rate_limit_hit` Postgres function (`supabase/migrations/007_rate_limits.sql`).
  It fails open if the RPC is missing/unreachable. **Migration 007 was not actually
  applied until 2026-11-24** — before that every limit was per-instance only. It is
  live now (function `search_path` pinned, execute revoked from anon/authenticated).
  `api/create-order` is also limited (10 per 10 min per IP) since each call creates a
  Razorpay order and, later, an abandoned-cart email/WhatsApp to whatever contact was typed.
- All customer- or vendor-supplied text in email HTML goes through `escapeHtml`
  (`lib/notify.ts`) — checkout is public, so an unescaped name would let anyone put a
  link into a real care@ email sent to any address. Keep it that way for new templates.
- Security headers (nosniff, X-Frame-Options, Referrer-Policy,
  Permissions-Policy) in `next.config.mjs`. Deliberately no CSP (Razorpay +
  GA/Meta inline scripts).
- Review tokens now cover combinations: verify-payment resolves mukhi from the
  product rows (`mukhi` + `beads[].mukhi`), slug regex is only a fallback.

**Inventory:** opt-in per product via `Product.stock` (`undefined`/`null` =
unlimited; a number = tracked, `0` = sold out). Checkout rejects qty over stock;
payments decrement atomically via `decrement_stock` Postgres function
(`supabase/migrations/002_rls_and_stock.sql`). Oversell window exists between
cart-add and payment — acceptable for low-volume one-of-a-kind beads.

See setup/deploy details in `README.md`.
