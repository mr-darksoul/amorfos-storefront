// Server-only: placing cash-on-delivery orders (called from api/create-order).
import { randomInt } from "node:crypto";
import { supabase } from "@/lib/supabase";
import { COD_OPEN_STATUSES } from "@/lib/cod";
import type { ClientContext } from "@/lib/paidOrder";
import type { SupabaseOrder } from "@/lib/shiprocket";

// No 0/O/1/I/L: customers read this reference out over WhatsApp.
const ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
function codReference(): string {
  return `COD-${Array.from({ length: 8 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("")}`;
}

export type PlaceCodResult =
  | { ok: true; order: SupabaseOrder }
  | { ok: false; status: number; error: string };

const OPEN_ORDER_MESSAGE =
  "You already have a cash on delivery order with us that hasn't been delivered yet. Please pay online for this one, or message us on WhatsApp.";

export async function placeCodOrder(input: {
  amount: number;
  subtotal: number;
  discount: number;
  shipping: number;
  customer: SupabaseOrder["customer"];
  items: SupabaseOrder["items"];
  clientContext: ClientContext;
}): Promise<PlaceCodResult> {
  // One open COD order per phone, and none after a parcel was refused.
  const { data: earlier, error: lookupErr } = await supabase()
    .from("orders")
    .select("status, fulfillment_status")
    .eq("payment_method", "cod")
    .eq("customer->>phone", input.customer.phone ?? "");
  if (lookupErr) {
    console.error("[cod] earlier-order lookup failed:", lookupErr);
    return { ok: false, status: 500, error: "Could not place your order. Please try again." };
  }
  if (earlier?.some((o) => COD_OPEN_STATUSES.includes(o.status as string))) {
    return { ok: false, status: 409, error: OPEN_ORDER_MESSAGE };
  }
  if (earlier?.some((o) => o.fulfillment_status === "returned")) {
    return {
      ok: false,
      status: 409,
      error:
        "Cash on delivery isn't available for this number. Please pay online, or message us on WhatsApp.",
    };
  }

  const { data: order, error } = await supabase()
    .from("orders")
    .insert({
      // The column is the shop-wide order reference; COD orders have no Razorpay id.
      razorpay_order_id: codReference(),
      payment_method: "cod",
      status: "cod_pending",
      amount: input.amount,
      subtotal: input.subtotal,
      discount: input.discount,
      shipping: input.shipping,
      customer: input.customer,
      items: input.items,
      client_context: input.clientContext,
    })
    .select("*")
    .single();

  if (error || !order) {
    // The partial unique index (migration 014) catches a double tap.
    if (error?.code === "23505") return { ok: false, status: 409, error: OPEN_ORDER_MESSAGE };
    console.error("[cod] could not save order:", error);
    return { ok: false, status: 500, error: "Could not place your order. Please try again." };
  }
  return { ok: true, order: order as SupabaseOrder };
}
