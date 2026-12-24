import { NextResponse, after } from "next/server";
import Razorpay from "razorpay";
import { getAdminProducts } from "@/lib/adminProducts";
import { supabase, isSupabaseConfigured } from "@/lib/supabase";
import { site } from "@/lib/site";
import { validateCustomer, digitsOnly } from "@/lib/validateCustomer";
import { clientContextFromRequest } from "@/lib/paidOrder";
import { rateLimitGlobal, clientIp } from "@/lib/ratelimit";
import { discountFor, shippingFor } from "@/lib/promo";
import { COD, codAllowed, codRangeText } from "@/lib/cod";
import { placeCodOrder } from "@/lib/codOrder";
import { sendCodPlacedEmail, sendCodToConfirmAlert } from "@/lib/notify";
import { offerCookieFrom, offerWindowOpen, readOfferStart } from "@/lib/offerToken";

export const runtime = "nodejs";

interface IncomingLine {
  id: string;
  qty: number;
}

export interface CustomerInfo {
  name: string;
  phone: string;
  email?: string;
  address?: string;
  city?: string;
  state?: string;
  pincode?: string;
}

const MAX_LINES = 50;

export async function POST(req: Request) {
  const keyId = process.env.RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;

  if (!keyId || !keySecret || keyId.includes("REPLACE_ME")) {
    return NextResponse.json(
      { error: "Payments are not configured yet." },
      { status: 503 },
    );
  }

  // This route is public and each call creates a Razorpay order plus a pending
  // row — which the abandoned-cart cron later emails/WhatsApps to whatever
  // contact was typed in. Throttle per IP so it can't be scripted into a spam
  // or WhatsApp-quality problem. 10 per 10 minutes leaves room for a real
  // buyer retrying a failed payment several times.
  const rl = await rateLimitGlobal(`create-order:${clientIp(req)}`, 10, 10 * 60 * 1000);
  if (!rl.ok) {
    return NextResponse.json(
      { error: "Too many checkout attempts. Please wait a few minutes and try again." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfter) } },
    );
  }

  let body: {
    items?: IncomingLine[];
    customer?: CustomerInfo;
    paymentMethod?: "online" | "cod";
    /** COD only: the total the shopper saw, so the door price is never a surprise. */
    expectedTotal?: number;
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const lines = body.items ?? [];
  if (!Array.isArray(lines) || lines.length === 0) {
    return NextResponse.json({ error: "Your cart is empty." }, { status: 400 });
  }
  if (lines.length > MAX_LINES) {
    return NextResponse.json({ error: "Too many items in one order." }, { status: 400 });
  }

  // Validate server-side — the client checks are convenience only and can be
  // bypassed by calling this route directly. Every order ships a physical
  // product, so name, phone, email and a full address are all required.
  const fieldErrors = validateCustomer(body.customer ?? {});
  if (Object.keys(fieldErrors).length > 0) {
    return NextResponse.json(
      { error: "Please check your contact and shipping details.", fields: fieldErrors },
      { status: 400 },
    );
  }

  const c = body.customer!;
  const customer: CustomerInfo = {
    name: c.name!.trim(),
    phone: digitsOnly(c.phone!),
    email: c.email!.trim(),
    address: c.address!.trim(),
    city: c.city!.trim(),
    state: c.state!.trim(),
    pincode: c.pincode!.trim(),
  };

  const products = await getAdminProducts();
  let subtotal = 0;
  const orderItems: {
    id: string;
    name: string;
    qty: number;
    price: number;
    category: string;
  }[] = [];

  for (const line of lines) {
    const product = products.find((p) => p.id === line.id);
    const qty = Math.max(1, Math.min(99, Math.floor(Number(line.qty) || 0)));
    if (!product) {
      return NextResponse.json({ error: `Unknown product: ${line.id}` }, { status: 400 });
    }
    // Inventory check (only for products that opt into stock tracking).
    if (typeof product.stock === "number" && qty > product.stock) {
      return NextResponse.json(
        {
          error:
            product.stock <= 0
              ? `${product.name} is sold out.`
              : `Only ${product.stock} left of ${product.name}.`,
        },
        { status: 409 },
      );
    }
    subtotal += product.price * qty;
    orderItems.push({
      id: product.id,
      name: product.name,
      qty,
      price: product.price,
      category: product.category,
    });
  }

  // Limited-time offer (lib/promo.ts): free shipping while it runs, plus the
  // discount only when paying online while this visitor's signed 11-minute
  // window is still open. Cash on delivery is always the normal price.
  const offerOpen = offerWindowOpen(readOfferStart(offerCookieFrom(req)));
  const discount = discountFor(subtotal, offerOpen && body.paymentMethod !== "cod");
  const shipping = shippingFor(subtotal);
  const amount = subtotal - discount + shipping;

  if (body.paymentMethod === "cod") {
    if (!codAllowed(subtotal)) {
      return NextResponse.json(
        {
          error: COD.enabled
            ? `Cash on delivery is available on orders of ${codRangeText}. Please pay online for this order.`
            : "Cash on delivery isn't available right now. Please pay online.",
        },
        { status: 400 },
      );
    }
    if (!isSupabaseConfigured()) {
      return NextResponse.json({ error: "Cash on delivery isn't available right now." }, { status: 503 });
    }
    // Online, Razorpay shows the final amount before paying. COD has no such
    // step, so stop if it is more than the total the shopper was shown.
    if (typeof body.expectedTotal !== "number" || amount > body.expectedTotal) {
      return NextResponse.json(
        { error: `Your total is now ₹${amount.toLocaleString("en-IN")}. Please check it and place the order again.` },
        { status: 409 },
      );
    }
    const codLimit = await rateLimitGlobal(`cod-order:${clientIp(req)}`, 5, 60 * 60 * 1000);
    if (!codLimit.ok) {
      return NextResponse.json(
        { error: "Too many cash on delivery orders from this connection. Please pay online or message us on WhatsApp." },
        { status: 429, headers: { "Retry-After": String(codLimit.retryAfter) } },
      );
    }

    const placed = await placeCodOrder({
      amount,
      subtotal,
      discount,
      shipping,
      customer,
      items: orderItems,
      clientContext: clientContextFromRequest(req),
    });
    if (!placed.ok) {
      return NextResponse.json({ error: placed.error }, { status: placed.status });
    }
    const { order } = placed;
    after(async () => {
      const results = await Promise.allSettled([
        sendCodPlacedEmail(order),
        sendCodToConfirmAlert(order),
      ]);
      results.forEach((r, i) => {
        if (r.status === "rejected") {
          console.error(`[cod] ${i === 0 ? "customer email" : "care@ alert"} FAILED for ${order.id}:`, r.reason);
        }
      });
    });
    return NextResponse.json({ codOrderId: order.id });
  }

  try {
    const razorpay = new Razorpay({ key_id: keyId, key_secret: keySecret });
    const order = await razorpay.orders.create({
      amount: amount * 100,
      currency: "INR",
      receipt: `amf_${Date.now()}`,
      notes: {
        brand: site.name,
        customer: customer.name,
        items: orderItems.map((i) => `${i.qty}× ${i.name}`).join(", ").slice(0, 480),
        ...(discount > 0 ? { offer: `${discount} off (limited-time offer)` } : {}),
      },
    });

    // Persist as a pending order if Supabase is configured. If this fails we
    // must NOT hand the client an orderId — otherwise the customer could pay
    // into an order that has no DB row, so verify-payment would update 0 rows
    // and no confirmation / fulfillment would ever happen.
    if (isSupabaseConfigured()) {
      const { error: insertErr } = await supabase().from("orders").insert({
        razorpay_order_id: order.id,
        amount,
        subtotal,
        discount,
        shipping,
        status: "pending",
        customer,
        items: orderItems,
        client_context: clientContextFromRequest(req),
      });
      if (insertErr) {
        console.error("Failed to persist pending order:", insertErr);
        return NextResponse.json(
          { error: "Could not start checkout. Please try again." },
          { status: 500 },
        );
      }
    }

    return NextResponse.json({
      orderId: order.id,
      amount: order.amount,
      currency: order.currency,
      subtotal,
      discount,
      shipping,
      keyId,
      customer,
    });
  } catch (err) {
    console.error("Razorpay order creation failed:", err);
    return NextResponse.json(
      { error: "Could not start checkout. Please try again." },
      { status: 502 },
    );
  }
}
