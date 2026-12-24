import { inr } from "./format";

/**
 * Cash on delivery (full COD, no advance). Limits are checked on the cart
 * subtotal in the browser and again in `api/create-order`.
 *
 * Order life cycle (`orders.status`, `payment_method = 'cod'`):
 *   cod_pending   → placed; nothing ships until it is confirmed on WhatsApp
 *   cod_confirmed → confirmed in /admin/orders; booked in Shiprocket
 *   paid          → delivered and cash collected (only now does it count as revenue)
 *   cancelled     → no reply, cancelled, or refused at the door (fulfillment 'returned')
 *
 * To stop taking COD: set `enabled: false` and deploy. Open orders still work.
 */
export const COD = {
  enabled: true,
  min: 499,
  max: 3000,
} as const;

export const codRangeText = `${inr(COD.min)}–${inr(COD.max)}`;

/** Whether a cart of this subtotal (₹) can be paid on delivery. */
export function codAllowed(subtotal: number): boolean {
  return COD.enabled && subtotal >= COD.min && subtotal <= COD.max;
}

/** COD statuses that still need something from us or the courier. */
export const COD_OPEN_STATUSES = ["cod_pending", "cod_confirmed"];

/** Statuses an order may be booked and shipped in. */
export function isShippable(status: string): boolean {
  return status === "paid" || status === "cod_confirmed";
}

/** wa.me link that opens a chat with the customer, confirmation text filled in. */
export function codConfirmLink(order: {
  razorpay_order_id: string;
  amount: number;
  customer: { name?: string; phone?: string; address?: string; city?: string; state?: string; pincode?: string };
  items: { name: string; qty: number }[];
}): string {
  const c = order.customer;
  const text = [
    `Hi ${c.name?.trim().split(/\s+/)[0] || "there"}, this is Amorfos. Thank you for your cash on delivery order ${order.razorpay_order_id}.`,
    order.items.map((i) => `${i.qty}× ${i.name}`).join("\n"),
    `To pay on delivery: ${inr(order.amount)}`,
    `Address: ${[c.address, c.city, c.state, c.pincode].filter(Boolean).join(", ")}`,
    "Please reply YES to confirm, and we will ship it within 1–2 days.",
  ].join("\n\n");
  return `https://wa.me/91${(c.phone ?? "").replace(/\D/g, "").slice(-10)}?text=${encodeURIComponent(text)}`;
}
