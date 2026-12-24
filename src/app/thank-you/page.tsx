import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { CheckIcon } from "@/components/icons";
import PaymentRef from "@/components/PaymentRef";
import PurchaseTracker from "@/components/PurchaseTracker";
import { supabase, isSupabaseConfigured } from "@/lib/supabase";
import type { TrackedItem } from "@/lib/analytics";
import { googleUserData, type GoogleUserData } from "@/lib/googleUserData";
import { site, waLink } from "@/lib/site";
import { inr } from "@/lib/format";

export const metadata: Metadata = {
  title: "Thank you for your order",
  description: "Your Amorfos order is confirmed.",
  robots: { index: false, follow: false },
  alternates: { canonical: "/thank-you" },
};

interface OrderItemRow {
  id: string;
  name: string;
  price: number;
  qty: number;
  category?: string;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Look up the order (paid, or cash on delivery) so the browser Purchase event carries a real value. */
async function getPurchase(
  paymentId: string | undefined,
  codOrderId: string | undefined,
): Promise<{
  reference: string;
  value: number;
  items: TrackedItem[];
  userData?: GoogleUserData;
} | null> {
  if (!isSupabaseConfigured()) return null;
  if (codOrderId ? !UUID_RE.test(codOrderId) : !paymentId) return null;
  try {
    const query = supabase()
      .from("orders")
      .select("razorpay_order_id, amount, items, status, customer");
    const { data } = await (codOrderId
      ? query.eq("id", codOrderId).eq("payment_method", "cod")
      : query.eq("razorpay_payment_id", paymentId!)
    ).maybeSingle();
    if (!data || (!codOrderId && data.status !== "paid")) return null;
    const items: TrackedItem[] = ((data.items as OrderItemRow[]) ?? []).map(
      (i) => ({
        id: i.id,
        name: i.name,
        price: i.price,
        qty: i.qty,
        category: i.category,
      }),
    );
    return {
      reference: data.razorpay_order_id as string,
      value: data.amount as number,
      items,
      userData: googleUserData(
        data.customer as { email?: string; phone?: string } | null,
      ),
    };
  } catch {
    return null;
  }
}

export default async function ThankYouPage({
  searchParams,
}: {
  searchParams: Promise<{ payment?: string; cod?: string }>;
}) {
  const { payment, cod } = await searchParams;
  const purchase = await getPurchase(payment, cod);

  if (cod) return <CodPlaced orderId={cod} purchase={purchase} />;

  return (
    <div className="mx-auto flex min-h-[70vh] max-w-2xl flex-col items-center justify-center px-5 py-20 text-center sm:px-8">
      {payment && purchase && (
        <PurchaseTracker
          eventId={payment}
          value={purchase.value}
          items={purchase.items}
          userData={purchase.userData}
        />
      )}
      <div className="grid size-16 place-items-center rounded-full border border-gold text-gold">
        <CheckIcon className="size-8" />
      </div>
      <p className="eyebrow mt-8 mb-3">Order confirmed</p>
      <h1 className="display text-4xl sm:text-5xl">Thank you for your order.</h1>
      <p className="mx-auto mt-5 max-w-md leading-relaxed text-ink-dim">
        Your payment was received and your order is being prepared with care. A
        confirmation will reach you shortly, and your Lab Certificate travels with
        the bead. Once your bead arrives, we&rsquo;ll email you a link to share
        your experience.
      </p>

      <Suspense fallback={null}>
        <PaymentRef />
      </Suspense>

      <div className="mt-9 flex flex-col items-center gap-4 sm:flex-row">
        <Link href="/shop" className="btn btn-primary">
          Continue shopping
        </Link>
        <Link href="/track" className="btn btn-outline">
          Track your order
        </Link>
        <a
          href={waLink("Hi Amorfos, I just placed an order and have a question.")}
          target="_blank"
          rel="noopener noreferrer"
          className="btn btn-outline"
        >
          Message us on WhatsApp
        </a>
      </div>

      <p className="mt-10 text-xs text-ink-faint">
        {site.name} · {site.address}
      </p>
    </div>
  );
}

/** Cash on delivery: nothing is paid yet, and the order ships only once confirmed. */
function CodPlaced({
  orderId,
  purchase,
}: {
  orderId: string;
  purchase: Awaited<ReturnType<typeof getPurchase>>;
}) {
  return (
    <div className="mx-auto flex min-h-[70vh] max-w-2xl flex-col items-center justify-center px-5 py-20 text-center sm:px-8">
      {purchase && (
        <PurchaseTracker
          eventId={orderId}
          value={purchase.value}
          items={purchase.items}
          userData={purchase.userData}
        />
      )}
      <div className="grid size-16 place-items-center rounded-full border border-gold text-gold">
        <CheckIcon className="size-8" />
      </div>
      <p className="eyebrow mt-8 mb-3">Order received</p>
      <h1 className="display text-4xl sm:text-5xl">One last step: confirm it.</h1>
      <p className="mx-auto mt-5 max-w-md leading-relaxed text-ink-dim">
        Send us a quick WhatsApp message to confirm your cash on delivery order. If we
        don&rsquo;t hear from you, we&rsquo;ll message you. Your order ships within 1–2 days
        of being confirmed.
      </p>

      {purchase && (
        <p className="mt-6 rounded-sm border border-line bg-paper-raised px-5 py-3 text-sm text-ink-dim">
          Order <span className="font-mono text-gold-soft">{purchase.reference}</span> · Pay{" "}
          <span className="text-ink">{inr(purchase.value)}</span> on delivery
        </p>
      )}

      <div className="mt-9 flex flex-col items-center gap-4 sm:flex-row">
        <a
          href={waLink(
            purchase
              ? `Hi Amorfos, I confirm my cash on delivery order ${purchase.reference} for ${inr(purchase.value)}.`
              : "Hi Amorfos, I'd like to confirm my cash on delivery order.",
          )}
          target="_blank"
          rel="noopener noreferrer"
          className="btn btn-primary"
        >
          Confirm on WhatsApp
        </a>
        <Link href="/shop" className="btn btn-outline">
          Continue shopping
        </Link>
      </div>

      <p className="mt-10 text-xs text-ink-faint">
        {site.name} · {site.address}
      </p>
    </div>
  );
}
