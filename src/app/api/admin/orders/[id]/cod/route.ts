import { NextResponse } from "next/server";
import { supabase, isSupabaseConfigured } from "@/lib/supabase";
import { runPostPaymentWork } from "@/lib/paidOrder";
import { cancelShiprocketOrder } from "@/lib/shiprocket";

export const runtime = "nodejs";
export const maxDuration = 60;

/**
 * Moves a cash-on-delivery order along (life cycle in lib/cod.ts):
 *   confirm   — the customer said yes: email them and book it in Shiprocket
 *   cancel    — no reply or changed their mind, before a courier has it
 *   delivered — cash collected; normally set by the Shiprocket webhook
 *   refused   — parcel came back; blocks further COD for that phone
 * `delivered` / `refused` are the manual fallback for parcels shipped outside
 * /admin/orders, which the webhook can't match. Auth: middleware.ts.
 */
const ACTIONS = ["confirm", "cancel", "delivered", "refused"] as const;
type Action = (typeof ACTIONS)[number];

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "Database not configured." }, { status: 503 });
  }

  const body = (await req.json().catch(() => ({}))) as { action?: Action };
  const action = body.action;
  if (!action || !ACTIONS.includes(action)) {
    return NextResponse.json({ error: "Unknown action." }, { status: 400 });
  }

  const { data: order } = await supabase()
    .from("orders")
    .select("*")
    .eq("id", id)
    .eq("payment_method", "cod")
    .maybeSingle();
  if (!order) {
    return NextResponse.json({ error: "Cash on delivery order not found." }, { status: 404 });
  }

  const now = new Date().toISOString();
  let from: string;
  let patch: Record<string, unknown>;

  if (action === "confirm") {
    from = "cod_pending";
    patch = { status: "cod_confirmed", cod_confirmed_at: now };
  } else if (action === "delivered") {
    from = "cod_confirmed";
    patch = { status: "paid", paid_at: now, fulfillment_status: "delivered" };
  } else if (action === "refused") {
    from = "cod_confirmed";
    patch = { status: "cancelled", fulfillment_status: "returned" };
  } else {
    from = order.status === "cod_confirmed" ? "cod_confirmed" : "cod_pending";
    patch = { status: "cancelled", fulfillment_status: "cancelled" };
    const shipmentCancelled = order.fulfillment_status === "cancelled";
    if (order.shiprocket_awb && !shipmentCancelled) {
      return NextResponse.json(
        { error: "A courier is already booked. Cancel the shipment in Shiprocket first." },
        { status: 409 },
      );
    }
    if (from === "cod_confirmed" && order.shiprocket_order_id && !shipmentCancelled) {
      try {
        await cancelShiprocketOrder(order.shiprocket_order_id);
      } catch (err) {
        console.error("[cod] Shiprocket cancel failed:", err);
        return NextResponse.json(
          { error: "Could not cancel it in Shiprocket, so nothing was changed. Try again, or cancel it there first." },
          { status: 502 },
        );
      }
    }
  }

  // The status guard makes a double click (or the webhook getting there first)
  // harmless: only one caller wins, so nobody is emailed or booked twice.
  const { data: moved, error } = await supabase()
    .from("orders")
    .update(patch)
    .eq("id", id)
    .eq("status", from)
    .select("id");
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  if (!moved || moved.length === 0) {
    return NextResponse.json(
      { error: "This order has already moved on. Refresh the page." },
      { status: 409 },
    );
  }

  // Awaited rather than after(): the page then shows the real Shiprocket state,
  // so nobody presses "Retry sync" on a booking that is still in progress.
  if (action === "confirm") {
    await runPostPaymentWork(order.razorpay_order_id, order.id);
  }
  return NextResponse.json({ ok: true });
}
