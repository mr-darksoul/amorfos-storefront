import path from "node:path";
import nodemailer, { type SendMailOptions, type Transporter } from "nodemailer";
import { site, waLink } from "@/lib/site";
import type { SupabaseOrder } from "@/lib/shiprocket";
import { codConfirmLink } from "@/lib/cod";

// ── Helpers ────────────────────────────────────────────────────────────────

function normalisePhone(phone: string): string {
  // Strip non-digits, remove leading 0, prefix with 91
  const digits = phone.replace(/\D/g, "").replace(/^0/, "");
  return digits.startsWith("91") ? digits : `91${digits}`;
}

function inrFormat(amount: number): string {
  return `₹${amount.toLocaleString("en-IN")}`;
}

/**
 * Escapes text for an HTML email body or attribute. Anything a shopper typed
 * (name, address) or an outside service sent (Shiprocket status, error text)
 * must go through this: checkout is public, so without it anyone could put a
 * link or markup into a real care@amorfos.in email sent to any address.
 */
export function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** The shopper's first name, HTML-escaped, for email greetings. */
function greetingName(order: SupabaseOrder): string {
  return escapeHtml(order.customer.name?.trim().split(/\s+/)[0] || "there");
}

// ── SMTP email (GoDaddy / any provider) ──────────────────────────────────────

let transporter: Transporter | null = null;

function smtpTransport(): Transporter | null {
  if (!process.env.SMTP_HOST || !process.env.SMTP_USER || !process.env.SMTP_PASS) {
    return null;
  }
  if (transporter) return transporter;

  const port = Number(process.env.SMTP_PORT || 465);
  transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    secure: port === 465, // true for 465 (SSL), false for 587 (STARTTLS)
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
  });
  return transporter;
}

async function sendEmail(
  to: string,
  subject: string,
  html: string,
  attachments?: SendMailOptions["attachments"],
): Promise<void> {
  const transport = smtpTransport();
  if (!transport) {
    console.warn("[email] SMTP not configured, skipping:", subject);
    return;
  }
  const from = process.env.SMTP_FROM || `${site.name} <${site.email}>`;
  await transport.sendMail({ from, to, subject, html, attachments });
}

// Internal ops alert to the brand inbox — used when a paid order's Shiprocket
// sync fails, so the failure never dies silently in serverless logs.
export async function sendOpsAlertEmail(subject: string, lines: string[]): Promise<void> {
  const body = lines
    .map(
      (line) =>
        `<p style="margin:0 0 10px;color:#5c4a2a;font-size:14px;line-height:1.6;">${line}</p>`,
    )
    .join("");
  await sendEmail(site.email, `[${site.name} ops] ${subject}`, baseEmailHtml(subject, body));
}

/** Wraps body HTML in the brand email template (used by the daily report). */
export function renderBrandEmail(title: string, bodyHtml: string): string {
  return baseEmailHtml(title, bodyHtml);
}

/** Internal email (e.g. the daily summary) — body must already be escaped. */
export async function sendInternalEmail(to: string, subject: string, bodyHtml: string): Promise<void> {
  await sendEmail(to, subject, baseEmailHtml(subject, bodyHtml));
}

function orderItemsHtml(order: SupabaseOrder): string {
  return order.items
    .map(
      (item) =>
        `<tr>
          <td style="padding:6px 0;color:#5c4a2a;font-size:13px;">${escapeHtml(item.qty)}× ${escapeHtml(item.name)}</td>
          <td style="padding:6px 0;color:#5c4a2a;font-size:13px;text-align:right;">${inrFormat(item.price * item.qty)}</td>
        </tr>`,
    )
    .join("");
}

function baseEmailHtml(title: string, body: string): string {
  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#f6f1e7;font-family:'Georgia',serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#f6f1e7;padding:40px 20px;">
    <tr><td align="center">
      <table width="580" cellpadding="0" cellspacing="0" style="max-width:580px;background:#efe7d5;border-radius:4px;overflow:hidden;">
        <!-- Header -->
        <tr><td style="background:#221b12;padding:28px 36px;">
          <p style="margin:0;color:#f6f1e7;font-family:'Georgia',serif;font-size:22px;letter-spacing:0.12em;">${site.name}</p>
          <p style="margin:4px 0 0;color:#97712f;font-size:11px;letter-spacing:0.2em;text-transform:uppercase;">Authentic Rudraksha</p>
        </td></tr>
        <!-- Body -->
        <tr><td style="padding:36px;">
          <h1 style="margin:0 0 20px;color:#221b12;font-family:'Georgia',serif;font-size:22px;font-weight:normal;">${title}</h1>
          ${body}
          <!-- Footer -->
          <hr style="margin:28px 0;border:none;border-top:1px solid #d4c9b0;">
          <p style="margin:0;color:#8a7355;font-size:12px;line-height:1.6;">
            Questions? WhatsApp us at <a href="${waLink()}" style="color:#97712f;">${site.whatsappDisplay}</a>
            or email <a href="mailto:${site.email}" style="color:#97712f;">${site.email}</a>
          </p>
          <p style="margin:8px 0 0;color:#b5a48a;font-size:11px;">${site.name} · ${site.address}</p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
}

export async function sendOrderConfirmationEmail(order: SupabaseOrder, reviewUrl?: string): Promise<void> {
  if (!order.customer.email) return;

  const body = `
    <p style="margin:0 0 16px;color:#5c4a2a;font-size:14px;line-height:1.7;">
      ${order.payment_method === "cod"
        ? `Hi ${greetingName(order)}, your cash on delivery order is confirmed.
      Please keep <strong style="color:#221b12;">${inrFormat(order.amount)}</strong> ready in cash for the courier. We'll update you once it ships.`
        : `Hi ${greetingName(order)}, your order has been received and payment confirmed.
      We'll update you once it ships.`}
    </p>
    <table width="100%" cellpadding="0" cellspacing="0" style="border-top:1px solid #d4c9b0;border-bottom:1px solid #d4c9b0;margin:16px 0;">
      ${orderItemsHtml(order)}
      ${order.discount ? `<tr>
        <td style="padding:8px 0 0;color:#8a7355;font-size:12px;">Offer discount</td>
        <td style="padding:8px 0 0;color:#8a7355;font-size:12px;text-align:right;">−${inrFormat(order.discount)}</td>
      </tr>` : ""}
      <tr>
        <td style="padding:8px 0 4px;color:#8a7355;font-size:12px;">Shipping</td>
        <td style="padding:8px 0 4px;color:#8a7355;font-size:12px;text-align:right;">${order.shipping === 0 ? "Free" : inrFormat(order.shipping)}</td>
      </tr>
      <tr>
        <td style="padding:4px 0 8px;color:#221b12;font-size:15px;font-family:'Georgia',serif;">Total</td>
        <td style="padding:4px 0 8px;color:#221b12;font-size:15px;font-family:'Georgia',serif;text-align:right;">${inrFormat(order.amount)}</td>
      </tr>
    </table>
    <p style="margin:16px 0 0;color:#5c4a2a;font-size:13px;">
      You can track your order at
      <a href="${site.url}/track" style="color:#97712f;">${site.url}/track</a>
      once it ships.
    </p>
    ${reviewUrl ? `
    <div style="margin:24px 0 0;padding:20px;background:#f6f1e7;border-radius:4px;text-align:center;">
      <p style="margin:0 0 12px;color:#5c4a2a;font-size:13px;line-height:1.6;">
        Once your order arrives, we'd love to hear your thoughts.
      </p>
      <a href="${reviewUrl}" style="display:inline-block;background:#97712f;color:#f6f1e7;font-size:12px;padding:10px 24px;border-radius:2px;text-decoration:none;letter-spacing:0.1em;text-transform:uppercase;">
        Leave a Review
      </a>
    </div>` : ""}`;

  await sendEmail(
    order.customer.email,
    `Your ${site.name} order is confirmed`,
    baseEmailHtml("Order confirmed", body),
  );
}

/** Sent when a COD order is placed: nothing ships until it is confirmed. */
export async function sendCodPlacedEmail(order: SupabaseOrder): Promise<void> {
  if (!order.customer.email) return;

  const confirmLink = escapeHtml(
    waLink(
      `Hi ${site.name}, I confirm my cash on delivery order ${order.razorpay_order_id} for ${inrFormat(order.amount)}.`,
    ),
  );
  const body = `
    <p style="margin:0 0 16px;color:#5c4a2a;font-size:14px;line-height:1.7;">
      Hi ${greetingName(order)}, we've received your cash on delivery order
      <strong style="color:#221b12;">${escapeHtml(order.razorpay_order_id)}</strong>.
      Please confirm it on WhatsApp so we can ship it.
    </p>
    <table width="100%" cellpadding="0" cellspacing="0" style="border-top:1px solid #d4c9b0;border-bottom:1px solid #d4c9b0;margin:16px 0;">
      ${orderItemsHtml(order)}
      <tr>
        <td style="padding:8px 0;color:#221b12;font-size:15px;">To pay on delivery</td>
        <td style="padding:8px 0;color:#221b12;font-size:15px;text-align:right;">${inrFormat(order.amount)}</td>
      </tr>
    </table>
    <p style="margin:20px 0;">
      <a href="${confirmLink}" style="display:inline-block;background:#97712f;color:#f6f1e7;font-size:13px;padding:11px 26px;border-radius:2px;text-decoration:none;letter-spacing:0.08em;">
        Confirm on WhatsApp
      </a>
    </p>
    <p style="margin:0;color:#8a7355;font-size:12px;line-height:1.6;">
      Didn&rsquo;t place this order? You can ignore this email. Unconfirmed orders are not shipped.
    </p>`;

  await sendEmail(
    order.customer.email,
    `Please confirm your ${site.name} order`,
    baseEmailHtml("Confirm your order", body),
  );
}

/** Tells care@ that a COD order is waiting for its WhatsApp confirmation. */
export async function sendCodToConfirmAlert(order: SupabaseOrder): Promise<void> {
  const c = order.customer;
  await sendOpsAlertEmail(`COD order to confirm: ${inrFormat(order.amount)}`, [
    `<strong>${escapeHtml(order.razorpay_order_id)}</strong> · ${escapeHtml(c.name ?? "—")} · ${escapeHtml(c.phone ?? "—")}`,
    order.items.map((i) => `${escapeHtml(i.qty)}× ${escapeHtml(i.name)}`).join("<br>"),
    escapeHtml([c.address, c.city, c.state, c.pincode].filter(Boolean).join(", ")),
    `<a href="${escapeHtml(codConfirmLink(order))}" style="color:#97712f;">Message the customer on WhatsApp</a>, then press Confirm or Cancel in <a href="${site.url}/admin/orders" style="color:#97712f;">/admin/orders</a>. Nothing ships until you confirm.`,
  ]);
}

export async function sendShippingUpdateEmail(
  order: SupabaseOrder,
  status: string,
  awb: string,
): Promise<void> {
  if (!order.customer.email) return;

  const isDelivered = status.toLowerCase().includes("deliver");
  const subject = isDelivered
    ? `Your ${site.name} order has been delivered`
    : `Your ${site.name} order is on its way`;

  const trackUrl = escapeHtml(`${site.url}/track?awb=${encodeURIComponent(awb)}`);

  const body = `
    <p style="margin:0 0 16px;color:#5c4a2a;font-size:14px;line-height:1.7;">
      Hi ${greetingName(order)} — ${
        isDelivered
          ? "your order has been delivered. We hope you love your Rudraksha."
          : `your order is now <strong style="color:#221b12;">${escapeHtml(status)}</strong>.`
      }
    </p>
    <p style="margin:0 0 20px;">
      <a href="${trackUrl}" style="display:inline-block;background:#97712f;color:#f6f1e7;font-size:13px;padding:10px 24px;border-radius:2px;text-decoration:none;letter-spacing:0.08em;">
        Track your order
      </a>
    </p>
    <p style="margin:0;color:#8a7355;font-size:12px;">AWB: ${escapeHtml(awb)}</p>`;

  await sendEmail(
    order.customer.email,
    subject,
    baseEmailHtml(isDelivered ? "Delivered" : "Order shipped", body),
  );
}

// ── Newsletter double opt-in ─────────────────────────────────────────────────

/**
 * Sends a lightweight confirmation email (no attachment) to a new subscriber.
 * Only once they click `confirmUrl` do we email the actual guide. This keeps a
 * flood of fake/random signups from ever triggering a 5 MB PDF send, and keeps
 * the confirmed audience clean.
 */
export async function sendConfirmationEmail(to: string, confirmUrl: string): Promise<void> {
  const body = `
    <p style="margin:0 0 16px;color:#5c4a2a;font-size:14px;line-height:1.7;">
      Thank you for your interest in Amorfos. One quick step before we send your copy of
      <em>The Complete Guide to Choosing Your Rudraksha Mukhi</em> — please confirm this is you.
    </p>
    <p style="margin:24px 0 0;">
      <a href="${confirmUrl}" style="display:inline-block;background:#97712f;color:#f6f1e7;font-size:13px;padding:11px 26px;border-radius:2px;text-decoration:none;letter-spacing:0.08em;">
        Confirm &amp; send me the guide
      </a>
    </p>
    <p style="margin:20px 0 0;color:#8a7355;font-size:12px;line-height:1.6;">
      If you didn&rsquo;t request this, you can safely ignore this email — nothing further
      will be sent and your address won&rsquo;t be added to our list.
    </p>`;

  await sendEmail(
    to,
    `Confirm your guide to choosing a Rudraksha mukhi`,
    baseEmailHtml("Just one step", body),
  );
}

// ── Lead-magnet guide ───────────────────────────────────────────────────────

// The PDF lives outside /public (so it isn't directly downloadable) and is
// bundled into the subscribe function via `outputFileTracingIncludes` in
// next.config.mjs. Read from cwd at runtime.
const GUIDE_PATH = path.join(process.cwd(), "assets/lead-magnet/rudraksha-mukhi-guide.pdf");
const GUIDE_FILENAME = "The Complete Guide to Choosing Your Rudraksha Mukhi.pdf";

/** Emails the Rudraksha mukhi guide as a PDF attachment to a new subscriber. */
export async function sendLeadMagnetEmail(to: string): Promise<void> {
  const body = `
    <p style="margin:0 0 16px;color:#5c4a2a;font-size:14px;line-height:1.7;">
      Thank you for your interest in Amorfos. As promised, your copy of
      <em>The Complete Guide to Choosing Your Rudraksha Mukhi</em> is attached to this email.
    </p>
    <p style="margin:0 0 16px;color:#5c4a2a;font-size:14px;line-height:1.7;">
      Inside you&rsquo;ll find each mukhi from one to fourteen — its ruling deity and
      planet, beej mantra, and who traditionally wears it — along with how to read a
      bead and tell a genuine one from a fake. No miracles, just tradition and what
      Lab Certification really means.
    </p>
    <p style="margin:24px 0 0;">
      <a href="${site.url}/shop" style="display:inline-block;background:#97712f;color:#f6f1e7;font-size:13px;padding:11px 26px;border-radius:2px;text-decoration:none;letter-spacing:0.08em;">
        Explore the collection
      </a>
    </p>
    <p style="margin:20px 0 0;color:#8a7355;font-size:12px;line-height:1.6;">
      Every Amorfos bead is Lab Certified and sent sealed. If you have a question
      before you choose, just reply to this email or message us on WhatsApp — a real
      person answers.
    </p>`;

  await sendEmail(
    to,
    `Your guide to choosing a Rudraksha mukhi`,
    baseEmailHtml("Your guide is here", body),
    [{ filename: GUIDE_FILENAME, path: GUIDE_PATH, contentType: "application/pdf" }],
  );
}

// ── WhatsApp Cloud API ─────────────────────────────────────────────────────

function isWhatsAppConfigured(): boolean {
  return !!(process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID);
}

export async function sendWhatsApp(
  phone: string,
  templateName: string,
  components: unknown[] = [],
): Promise<void> {
  if (!isWhatsAppConfigured()) return;

  const to = normalisePhone(phone);
  const url = `https://graph.facebook.com/v18.0/${process.env.WHATSAPP_PHONE_NUMBER_ID}/messages`;

  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}`,
    },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      to,
      type: "template",
      template: {
        name: templateName,
        language: { code: "en" },
        components,
      },
    }),
  });

  if (!res.ok) {
    const body = await res.text();
    console.error(`[whatsapp] send failed (${res.status}): ${body}`);
  }
}

export async function sendOrderConfirmationWhatsApp(order: SupabaseOrder): Promise<void> {
  if (!order.customer.phone || !process.env.WHATSAPP_ORDER_TEMPLATE_NAME) return;

  // Template parameters depend on your approved Meta template.
  // Example: template body "Hi {{1}}, your order of ₹{{2}} is confirmed. Track at {{3}}"
  await sendWhatsApp(order.customer.phone, process.env.WHATSAPP_ORDER_TEMPLATE_NAME, [
    {
      type: "body",
      parameters: [
        { type: "text", text: order.customer.name?.split(" ")[0] || "there" },
        { type: "text", text: inrFormat(order.amount) },
        { type: "text", text: `${site.url}/track` },
      ],
    },
  ]);
}

export async function sendShippingUpdateWhatsApp(
  order: SupabaseOrder,
  status: string,
  awb: string,
): Promise<void> {
  if (!order.customer.phone || !process.env.WHATSAPP_SHIPPING_TEMPLATE_NAME) return;

  // Example: template body "Hi {{1}}, your order is now {{2}}. Track: {{3}}"
  await sendWhatsApp(order.customer.phone, process.env.WHATSAPP_SHIPPING_TEMPLATE_NAME, [
    {
      type: "body",
      parameters: [
        { type: "text", text: order.customer.name?.split(" ")[0] || "there" },
        { type: "text", text: status },
        { type: "text", text: `${site.url}/track?awb=${encodeURIComponent(awb)}` },
      ],
    },
  ]);
}

// ── Abandoned-cart recovery ─────────────────────────────────────────────────

/** A short, human summary of the cart for a recovery message. */
function cartSummary(order: SupabaseOrder): string {
  const items = order.items ?? [];
  if (items.length === 0) return "your selection";
  const first = `${items[0].qty}× ${items[0].name}`;
  return items.length === 1 ? first : `${first} +${items.length - 1} more`;
}

/** Deep-link the customer back to the bead they were buying. */
function recoveryLink(order: SupabaseOrder): string {
  const firstId = order.items?.[0]?.id;
  return firstId ? `${site.url}/shop/${encodeURIComponent(firstId)}` : `${site.url}/shop`;
}

export async function sendAbandonedCartWhatsApp(order: SupabaseOrder): Promise<void> {
  if (!order.customer.phone || !process.env.WHATSAPP_ABANDONED_TEMPLATE_NAME) return;

  // Example approved template body:
  //   "Hi {{1}}, your {{2}} is still reserved at Amorfos. Complete your order
  //    here: {{3}}. Questions? Just reply to this message."
  await sendWhatsApp(order.customer.phone, process.env.WHATSAPP_ABANDONED_TEMPLATE_NAME, [
    {
      type: "body",
      parameters: [
        { type: "text", text: order.customer.name?.split(" ")[0] || "there" },
        { type: "text", text: cartSummary(order) },
        { type: "text", text: recoveryLink(order) },
      ],
    },
  ]);
}

export async function sendAbandonedCartEmail(order: SupabaseOrder): Promise<void> {
  if (!order.customer.email) return;

  const link = escapeHtml(recoveryLink(order));
  const body = `
    <p style="margin:0 0 16px;color:#5c4a2a;font-size:14px;line-height:1.7;">
      Hi ${greetingName(order)}, you left something with us —
      and it&rsquo;s still here, certified and ready.
    </p>
    <table width="100%" cellpadding="0" cellspacing="0" style="border-top:1px solid #d4c9b0;border-bottom:1px solid #d4c9b0;margin:16px 0;">
      ${orderItemsHtml(order)}
    </table>
    <p style="margin:16px 0 20px;">
      <a href="${link}" style="display:inline-block;background:#97712f;color:#f6f1e7;font-size:13px;padding:11px 26px;border-radius:2px;text-decoration:none;letter-spacing:0.08em;">
        Complete your order
      </a>
    </p>
    <p style="margin:0;color:#8a7355;font-size:12px;line-height:1.6;">
      Every Amorfos bead is Lab Certified and sent sealed. If you have a question
      before you decide, just reply or message us on WhatsApp — a real person answers.
    </p>`;

  await sendEmail(
    order.customer.email,
    `Your ${site.name} selection is still here`,
    baseEmailHtml("Still here for you", body),
  );
}
