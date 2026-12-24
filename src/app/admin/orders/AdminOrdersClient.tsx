"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { inr } from "@/lib/format";
import { downloadInvoice } from "@/lib/invoice";
import { codConfirmLink, isShippable } from "@/lib/cod";

interface OrderItem {
  id: string;
  name: string;
  qty: number;
  price: number;
}

interface Customer {
  name?: string;
  phone?: string;
  email?: string;
  address?: string;
  city?: string;
  state?: string;
  pincode?: string;
}

export interface Order {
  id: string;
  razorpay_order_id: string;
  razorpay_payment_id: string | null;
  amount: number;
  subtotal: number;
  discount?: number;
  shipping: number;
  status: "pending" | "paid" | "failed" | "cod_pending" | "cod_confirmed" | "cancelled";
  payment_method?: "prepaid" | "cod";
  cod_confirmed_at?: string | null;
  customer: Customer;
  items: OrderItem[];
  created_at: string;
  paid_at: string | null;
  // Shiprocket fields
  shiprocket_order_id?: string | null;
  shiprocket_shipment_id?: string | null;
  shiprocket_awb?: string | null;
  shiprocket_label_url?: string | null;
  fulfillment_status?: string | null;
}

const STATUS_LABEL: Record<Order["status"], string> = {
  pending: "Pending",
  paid: "Paid",
  failed: "Failed",
  cod_pending: "COD · confirm",
  cod_confirmed: "COD · confirmed",
  cancelled: "Cancelled",
};

const STATUS_CLASS: Record<Order["status"], string> = {
  pending: "bg-gold/15 text-gold",
  paid: "bg-green-700/20 text-green-600",
  failed: "bg-rudra/15 text-rudra",
  cod_pending: "bg-rudra/15 text-rudra",
  cod_confirmed: "bg-blue-700/15 text-blue-600",
  cancelled: "bg-paper-soft text-ink-faint",
};

const FULFILLMENT_LABEL: Record<string, string> = {
  unfulfilled: "Unfulfilled",
  synced: "Synced",
  processing: "Processing",
  shipped: "Shipped",
  out_for_delivery: "Out for delivery",
  delivered: "Delivered",
  delivery_issue: "Delivery issue",
  returned: "Returned (RTO)",
  cancelled: "Cancelled",
  failed: "Sync failed",
};

const FULFILLMENT_CLASS: Record<string, string> = {
  unfulfilled: "bg-paper-soft text-ink-faint",
  synced: "bg-gold/15 text-gold",
  processing: "bg-blue-700/15 text-blue-600",
  shipped: "bg-blue-700/20 text-blue-500",
  out_for_delivery: "bg-green-700/15 text-green-500",
  delivered: "bg-green-700/20 text-green-600",
  delivery_issue: "bg-rudra/15 text-rudra",
  returned: "bg-rudra/15 text-rudra",
  cancelled: "bg-paper-soft text-ink-faint",
  failed: "bg-rudra/15 text-rudra",
};

export default function AdminOrdersClient({ orders }: { orders: Order[] }) {
  const [expanded, setExpanded] = useState<string | null>(null);
  const [shipping, setShipping] = useState<Record<string, { loading: boolean; awb?: string; labelUrl?: string; error?: string }>>({});
  const [syncing, setSyncing] = useState<Record<string, { loading: boolean; shipmentId?: string; srOrderId?: string; error?: string }>>({});

  if (orders.length === 0) {
    return (
      <div className="py-16 text-center text-ink-faint">
        <p className="font-serif text-2xl">No orders yet.</p>
        <p className="mt-2 text-sm">Orders will appear here once customers complete checkout.</p>
      </div>
    );
  }

  async function handleRetrySync(orderId: string) {
    setSyncing((prev) => ({ ...prev, [orderId]: { loading: true } }));
    try {
      const res = await fetch(`/api/admin/orders/${orderId}/retry-sync`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        setSyncing((prev) => ({ ...prev, [orderId]: { loading: false, error: data.error || "Failed" } }));
      } else {
        setSyncing((prev) => ({
          ...prev,
          [orderId]: { loading: false, shipmentId: data.shipmentId, srOrderId: data.shiprocketOrderId },
        }));
      }
    } catch {
      setSyncing((prev) => ({ ...prev, [orderId]: { loading: false, error: "Network error" } }));
    }
  }

  async function handleShip(orderId: string) {
    setShipping((prev) => ({ ...prev, [orderId]: { loading: true } }));
    try {
      const res = await fetch(`/api/admin/orders/${orderId}/ship`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        setShipping((prev) => ({ ...prev, [orderId]: { loading: false, error: data.error || "Failed" } }));
      } else {
        setShipping((prev) => ({ ...prev, [orderId]: { loading: false, awb: data.awb, labelUrl: data.labelUrl } }));
      }
    } catch {
      setShipping((prev) => ({ ...prev, [orderId]: { loading: false, error: "Network error" } }));
    }
  }

  return (
    <div className="overflow-x-auto rounded-sm border border-line">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-line bg-paper text-left">
            {["Date", "Customer", "Items", "Amount", "Status", ""].map((h) => (
              <th
                key={h}
                className="px-4 py-3 text-xs uppercase tracking-[0.16em] text-ink-faint font-normal whitespace-nowrap"
              >
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {orders.map((o) => {
            const shipState = shipping[o.id];
            const syncState = syncing[o.id];
            const awb = shipState?.awb || o.shiprocket_awb;
            const labelUrl = shipState?.labelUrl || o.shiprocket_label_url;
            const shipmentId = syncState?.shipmentId || o.shiprocket_shipment_id;
            const srOrderId = syncState?.srOrderId || o.shiprocket_order_id;
            const fulfillment = syncState?.shipmentId ? "synced" : o.fulfillment_status || "unfulfilled";

            return (
              <>
                <tr
                  key={o.id}
                  className="hover:bg-paper/50 cursor-pointer"
                  onClick={() => setExpanded(expanded === o.id ? null : o.id)}
                >
                  <td className="px-4 py-3 text-ink-dim whitespace-nowrap">
                    {new Date(o.created_at).toLocaleDateString("en-IN", {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                    })}
                  </td>
                  <td className="px-4 py-3">
                    <p className="text-ink">{o.customer.name || "—"}</p>
                    <p className="text-xs text-ink-faint">{o.customer.phone || ""}</p>
                  </td>
                  <td className="px-4 py-3 text-ink-dim">
                    {o.items.map((i) => `${i.qty}× ${i.name}`).join(", ")}
                  </td>
                  <td className="px-4 py-3 tabular-nums text-ink whitespace-nowrap">
                    {inr(o.amount)}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-col gap-1">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[0.65rem] uppercase tracking-wide w-fit ${STATUS_CLASS[o.status]}`}
                      >
                        {STATUS_LABEL[o.status]}
                      </span>
                      {(isShippable(o.status) || fulfillment === "returned") && (
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[0.65rem] uppercase tracking-wide w-fit ${FULFILLMENT_CLASS[fulfillment] || FULFILLMENT_CLASS.unfulfilled}`}
                        >
                          {FULFILLMENT_LABEL[fulfillment] || fulfillment}
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-xs text-gold-soft">
                    {expanded === o.id ? "▲" : "▼"}
                  </td>
                </tr>

                {expanded === o.id && (
                  <tr key={`${o.id}-detail`} className="bg-paper-raised">
                    <td colSpan={6} className="px-6 py-5">
                      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
                        <div>
                          <p className="eyebrow mb-2">Customer</p>
                          <p className="text-ink">{o.customer.name || "—"}</p>
                          <p className="text-ink-dim">{o.customer.phone || "—"}</p>
                          {o.customer.email && <p className="text-ink-dim">{o.customer.email}</p>}
                        </div>
                        {(o.customer.address || o.customer.city) && (
                          <div>
                            <p className="eyebrow mb-2">Shipping address</p>
                            <p className="text-ink-dim">{o.customer.address}</p>
                            <p className="text-ink-dim">
                              {[o.customer.city, o.customer.state, o.customer.pincode]
                                .filter(Boolean)
                                .join(", ")}
                            </p>
                          </div>
                        )}
                        <div>
                          <p className="eyebrow mb-2">Payment</p>
                          <p className="font-mono text-xs text-ink-dim break-all">
                            {o.razorpay_payment_id || o.razorpay_order_id}
                          </p>
                          {o.paid_at && (
                            <p className="mt-1 text-xs text-ink-faint">
                              Paid {new Date(o.paid_at).toLocaleString("en-IN")}
                            </p>
                          )}
                          {o.payment_method === "cod" && (
                            <CodActions order={o} hasAwb={!!awb} />
                          )}
                          {isShippable(o.status) && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                downloadInvoice(o);
                              }}
                              className="btn btn-outline mt-3 px-3 py-1.5 text-xs"
                            >
                              Download invoice
                            </button>
                          )}
                        </div>
                        <div>
                          <p className="eyebrow mb-2">Order breakdown</p>
                          <ul className="space-y-1">
                            {o.items.map((item) => (
                              <li key={item.id} className="flex justify-between text-xs text-ink-dim">
                                <span>{item.qty}× {item.name}</span>
                                <span className="tabular-nums">{inr(item.price * item.qty)}</span>
                              </li>
                            ))}
                          </ul>
                          {!!o.discount && (
                            <div className="mt-2 border-t border-line pt-2 flex justify-between text-xs text-ink-dim">
                              <span>Offer discount</span>
                              <span className="tabular-nums">−{inr(o.discount)}</span>
                            </div>
                          )}
                          <div className={`${o.discount ? "" : "mt-2 border-t border-line pt-2 "}flex justify-between text-xs text-ink-dim`}>
                            <span>Shipping</span>
                            <span>{o.shipping === 0 ? "Free" : inr(o.shipping)}</span>
                          </div>
                          <div className="flex justify-between text-sm text-ink font-serif mt-1">
                            <span>Total</span>
                            <span className="tabular-nums">{inr(o.amount)}</span>
                          </div>
                        </div>
                        {isShippable(o.status) && (
                          <div>
                            <p className="eyebrow mb-2">Fulfillment</p>
                            {!shipmentId && !srOrderId && (
                              <div className="space-y-2">
                                <p className="text-xs text-ink-faint">
                                  {fulfillment === "failed"
                                    ? "Automatic Shiprocket sync failed."
                                    : "Not yet synced to Shiprocket."}
                                </p>
                                <button
                                  type="button"
                                  disabled={syncState?.loading}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleRetrySync(o.id);
                                  }}
                                  className="btn btn-outline px-3 py-1.5 text-xs disabled:opacity-50"
                                >
                                  {syncState?.loading ? "Syncing…" : "Retry sync"}
                                </button>
                                {syncState?.error && (
                                  <p className="text-xs text-rudra">{syncState.error}</p>
                                )}
                              </div>
                            )}
                            {srOrderId && (
                              <p className="font-mono text-xs text-ink-dim break-all">
                                SR #{srOrderId}
                              </p>
                            )}
                            {awb ? (
                              <div className="mt-2 space-y-2">
                                <p className="text-xs text-ink-dim">
                                  AWB: <span className="font-mono">{awb}</span>
                                </p>
                                {labelUrl && (
                                  <a
                                    href={labelUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    onClick={(e) => e.stopPropagation()}
                                    className="btn btn-outline px-3 py-1.5 text-xs inline-block"
                                  >
                                    Print label
                                  </a>
                                )}
                              </div>
                            ) : shipmentId ? (
                              <div className="mt-2">
                                <button
                                  type="button"
                                  disabled={shipState?.loading}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleShip(o.id);
                                  }}
                                  className="btn btn-primary px-3 py-1.5 text-xs disabled:opacity-50"
                                >
                                  {shipState?.loading ? "Generating…" : "Ready to ship"}
                                </button>
                                {shipState?.error && (
                                  <p className="mt-1 text-xs text-rudra">{shipState.error}</p>
                                )}
                              </div>
                            ) : null}
                          </div>
                        )}
                      </div>
                    </td>
                  </tr>
                )}
              </>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

type CodAction = "confirm" | "cancel" | "delivered" | "refused";

const COD_WARNING: Record<CodAction, string> = {
  confirm: "Has the customer confirmed? This emails them and books the order in Shiprocket.",
  cancel: "Cancel this order? The customer is not told automatically.",
  delivered: "Mark as delivered and cash collected? It will count as revenue.",
  refused: "Mark as refused / returned? This phone number won't be able to use COD again.",
};

/** What to do next with a cash-on-delivery order. */
function CodActions({ order, hasAwb }: { order: Order; hasAwb: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState<CodAction | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function run(action: CodAction) {
    if (!window.confirm(COD_WARNING[action])) return;
    setBusy(action);
    setError(null);
    try {
      const res = await fetch(`/api/admin/orders/${order.id}/cod`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const data = await res.json();
      if (!res.ok) setError(data.error || "Failed");
      else router.refresh();
    } catch {
      setError("Network error. Refresh the page to see where the order stands.");
    }
    setBusy(null);
  }

  const button = (action: CodAction, label: string, primary = false) => (
    <button
      type="button"
      disabled={busy !== null}
      onClick={() => run(action)}
      className={`btn ${primary ? "btn-primary" : "btn-outline"} px-3 py-1.5 text-xs disabled:opacity-50`}
    >
      {busy === action ? "Working…" : label}
    </button>
  );

  const waitingHours = Math.floor((Date.now() - new Date(order.created_at).getTime()) / 3_600_000);
  const canCancel = !hasAwb || order.fulfillment_status === "cancelled";

  return (
    <div className="mt-2 space-y-2">
      {order.status === "cod_pending" && (
        <>
          <p className="text-xs text-ink-dim">
            Waiting {waitingHours < 1 ? "less than an hour" : `${waitingHours} h`} for confirmation.
            {waitingHours >= 48 && " No reply in 48 hours: cancel it."}
          </p>
          <div className="flex flex-wrap gap-2">
            <a
              href={codConfirmLink(order)}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-outline px-3 py-1.5 text-xs"
            >
              Message on WhatsApp
            </a>
            {button("confirm", "Confirm order", true)}
            {button("cancel", "Cancel")}
          </div>
        </>
      )}
      {order.status === "cod_confirmed" && (
        <>
          <p className="text-xs text-ink-dim">Courier collects {inr(order.amount)} in cash.</p>
          <div className="flex flex-wrap gap-2">
            {button("delivered", "Delivered, cash collected")}
            {button("refused", "Refused / returned")}
            {canCancel && button("cancel", "Cancel")}
          </div>
        </>
      )}
      {error && <p className="text-xs text-rudra">{error}</p>}
    </div>
  );
}
