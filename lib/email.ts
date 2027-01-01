import "server-only";
import { Resend } from "resend";
import { supabaseAdmin } from "@/lib/supabase";
import { appointmentPrice } from "@/lib/appointments";
import { SITE_URL as SITE } from "@/lib/site";
import { PAYMENT_COLUMNS, everyInterval, money, type Payment } from "@/lib/payment-types";

const FROM = process.env.RESEND_FROM_EMAIL || "Crowns Enchanted <bookings@crownsenchanted.com>";
const ADMIN_EMAIL = "ashleyharris977@gmail.com";
const PHONE = "470-495-8894";
const ADDRESS = "2900 Delk Road SE, Suite 17, Marietta, GA 30067";

let _resend: Resend | null = null;
function resend(): Resend | null {
  const key = process.env.RESEND_API_KEY;
  if (!key) return null;
  if (!_resend) _resend = new Resend(key);
  return _resend;
}

export const emailReady = () => Boolean(process.env.RESEND_API_KEY);

/** Sends an email via Resend. True once Resend has taken it. No-ops (logs) when RESEND_API_KEY is unset. */
async function sendEmail(opts: { to: string; subject: string; html: string; replyTo?: string }) {
  const client = resend();
  if (!client) {
    console.warn(`[email] RESEND_API_KEY not set, skipped "${opts.subject}"`);
    return false;
  }
  const { error } = await client.emails.send({ from: FROM, ...opts });
  if (error) console.error(`[email] "${opts.subject}" failed:`, error);
  return !error;
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

/** "Thursday, January 7, 2027 at 11:00 AM", always in the salon's time zone. */
function formatWhen(iso: string) {
  const d = new Date(iso);
  const timeZone = "America/New_York";
  const date = d.toLocaleDateString("en-US", { weekday: "long", year: "numeric", month: "long", day: "numeric", timeZone });
  const time = d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone });
  return { date, full: `${date} at ${time}` };
}

type Layout = {
  title: string;
  intro: string;
  rows: [label: string, value: string][];
  buttons?: { label: string; url: string }[];
  note?: string;
};

/** Email clients ignore stylesheets, so everything is a table with inline styles. */
function layout({ title, intro, rows, buttons = [], note }: Layout) {
  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escapeHtml(title)}</title></head>
<body style="margin:0;padding:0;background:#f4f0f6;font-family:Helvetica,Arial,sans-serif;color:#2b2b2b;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f0f6;padding:32px 16px;"><tr><td align="center">
<table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;">
<tr><td style="background:#2d0a4e;border-radius:16px 16px 0 0;padding:28px 32px;text-align:center;font-family:Georgia,serif;font-size:26px;color:#d4a017;">Crowns Enchanted</td></tr>
<tr><td style="background:#ffffff;border-radius:0 0 16px 16px;padding:32px;">
<h1 style="margin:0 0 12px;font-family:Georgia,serif;font-size:24px;font-weight:normal;color:#2d0a4e;">${escapeHtml(title)}</h1>
<p style="margin:0 0 24px;font-size:15px;line-height:1.6;">${escapeHtml(intro)}</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:24px;">
${rows.map(([label, value]) => `<tr><td style="padding:10px 12px 10px 0;border-bottom:1px solid #e8e0ec;font-size:14px;color:#6b5f73;vertical-align:top;width:110px;">${escapeHtml(label)}</td><td style="padding:10px 0;border-bottom:1px solid #e8e0ec;font-size:15px;">${escapeHtml(value)}</td></tr>`).join("\n")}
</table>
${buttons.map((b, i) => `<a href="${escapeHtml(b.url)}" style="display:inline-block;margin:0 8px 12px 0;padding:12px 22px;border-radius:50px;font-size:14px;font-weight:bold;text-decoration:none;${i === 0 ? "background:#8f5f96;color:#ffffff;" : "border:1px solid #8f5f96;color:#8f5f96;"}">${escapeHtml(b.label)}</a>`).join("\n")}
${note ? `<p style="margin:12px 0 0;font-size:13px;line-height:1.6;color:#6b5f73;">${escapeHtml(note)}</p>` : ""}
</td></tr>
<tr><td style="padding:20px;text-align:center;font-size:12px;line-height:1.6;color:#6b5f73;">Crowns Enchanted, ${ADDRESS}<br>${PHONE}</td></tr>
</table></td></tr></table></body></html>`;
}

export type BookingEvent =
  | "requested" // customer booked, no deposit: waits for Ashley
  | "confirmed" // deposit paid, or Ashley accepted / added it
  | "rescheduled"
  | "cancelled_by_salon"
  | "cancelled_by_client";

type Row = {
  id: string;
  start_time: string;
  payment_status: string;
  price_cents: number | null;
  cancellation_reason: string | null;
  guest_name: string | null;
  guest_email: string | null;
  clients: { full_name: string; email: string | null } | null;
  services: { name: string; price_cents: number; deposit_cents: number } | null;
  staff: { name: string } | null;
  appointment_addons: { services: { name: string } | null }[] | null;
};

/**
 * Emails the people who need to know about a booking. Everything is read from
 * the database, so callers only say what happened. Never throws, and stays quiet
 * for visits in the past (Ashley tidying up old records).
 *
 * Call it inside `after()`: a promise left running is dropped once the
 * serverless function has answered.
 */
export async function notifyBooking(appointmentId: string, event: BookingEvent) {
  try {
    const { data } = await supabaseAdmin()
      .from("appointments")
      .select(
        "id, start_time, payment_status, price_cents, cancellation_reason, guest_name, guest_email, clients(full_name, email), services(name, price_cents, deposit_cents), staff(name), appointment_addons(services(name))"
      )
      .eq("id", appointmentId)
      .maybeSingle();
    const a = data as unknown as Row | null;
    if (!a || new Date(a.start_time) < new Date()) return;

    const name = a.clients?.full_name ?? a.guest_name ?? "Guest";
    const email = a.clients?.email || a.guest_email;
    const firstName = name.split(" ")[0];
    const service = a.services?.name ?? "Appointment";
    const extras = (a.appointment_addons ?? []).flatMap((x) => x.services?.name ?? []);
    const when = formatWhen(a.start_time);
    const price = appointmentPrice(a);

    const rows: Layout["rows"] = [
      ["Service", service],
      ["When", when.full],
      ...(extras.length ? [["Extras", extras.join(", ")] as [string, string]] : []),
      ...(a.staff ? [["Stylist", a.staff.name] as [string, string]] : []),
      ["Price", price > 0 ? money(price) : "Price varies"],
      ...(a.payment_status === "deposit_paid" && a.services
        ? [["Deposit paid", money(a.services.deposit_cents)] as [string, string]]
        : []),
    ];
    const jobs: Promise<boolean>[] = [];

    if (email && event !== "cancelled_by_client") {
      const copy = {
        requested: {
          subject: `We got your booking request: ${service}`,
          title: `Thanks, ${firstName}. We got your request.`,
          intro: "Ashley will look it over and you'll get another email once it's confirmed.",
        },
        confirmed: {
          subject: `Confirmed: ${service} on ${when.date}`,
          title: `You're booked, ${firstName}`,
          intro: "Your appointment is confirmed. We look forward to seeing you.",
        },
        rescheduled: {
          subject: `New time: ${service} on ${when.date}`,
          title: `Your appointment has a new time, ${firstName}`,
          intro: `Here are the new details. If this time doesn't work, call us at ${PHONE}.`,
        },
        cancelled_by_salon: {
          subject: `Cancelled: ${service} on ${when.date}`,
          title: "Your appointment was cancelled",
          intro: `Hi ${firstName}, this appointment has been cancelled. To pick a new time, book online or call us at ${PHONE}.`,
        },
      }[event];
      const cancelled = event === "cancelled_by_salon";
      jobs.push(
        sendEmail({
          to: email,
          replyTo: ADMIN_EMAIL,
          subject: copy.subject,
          html: layout({
            title: copy.title,
            intro: copy.intro,
            rows: cancelled ? rows.slice(0, 2) : [...rows, ["Where", ADDRESS]],
            buttons: cancelled
              ? [{ label: "Book a new time", url: `${SITE}/book` }]
              : [{ label: "View my appointments", url: `${SITE}/my-appointments` }],
            note: cancelled ? undefined : `Need to change something? Use the button above or call ${PHONE}.`,
          }),
        })
      );
    }

    // Ashley hears about what customers do, not about her own changes.
    const online = event === "requested" || (event === "confirmed" && a.payment_status === "deposit_paid");
    if (online || event === "cancelled_by_client") {
      const cancelled = event === "cancelled_by_client";
      jobs.push(
        sendEmail({
          to: ADMIN_EMAIL,
          ...(email ? { replyTo: email } : {}),
          subject: `${cancelled ? "Cancelled" : "New booking"}: ${name}, ${service}`,
          html: layout({
            title: cancelled ? `${name} cancelled` : `New booking from ${name}`,
            intro: cancelled
              ? "This time is open again on your calendar."
              : event === "requested"
                ? "This one is waiting for you to confirm it."
                : "The deposit is paid, so it's already confirmed.",
            rows: [
              ["Customer", name],
              ...(email ? [["Email", email] as [string, string]] : []),
              ...rows,
              ...(cancelled && a.cancellation_reason ? [["Reason", a.cancellation_reason] as [string, string]] : []),
            ],
            buttons: [
              cancelled
                ? { label: "Open calendar", url: `${SITE}/admin/calendar` }
                : { label: "Open bookings", url: `${SITE}/admin/bookings` },
            ],
          }),
        })
      );
    }
    await Promise.all(jobs);
  } catch (err) {
    console.error("[email] notifyBooking failed:", err);
  }
}

/** The link a client uses to pay. */
export function sendPaymentLink(p: Payment, link: string) {
  return sendEmail({
    to: p.customer_email,
    replyTo: ADMIN_EMAIL,
    subject: `Your payment to Crowns Enchanted: ${p.description}`,
    html: layout({
      title: `Hi ${p.customer_name.split(" ")[0] || "there"}, here's your payment link`,
      intro: "Use the button below to pay by card on a secure page.",
      rows: [
        ["For", p.description],
        ["Amount", p.kind === "membership" ? `${money(p.amount_cents)} ${everyInterval(p.billing_interval)}` : money(p.amount_cents)],
      ],
      buttons: [{ label: "Pay now", url: link }],
      note: `Questions? Reply to this email or call ${PHONE}.`,
    }),
  });
}

/** Receipt for the client, the code for whoever gets a gift card, and a heads-up for Ashley on card payments. Never throws. */
export async function notifyPayment(paymentId: string) {
  try {
    const { data } = await supabaseAdmin()
      .from("payments")
      .select(`${PAYMENT_COLUMNS}, gift_cards(code)`)
      .eq("id", paymentId)
      .maybeSingle();
    const p = data as unknown as (Payment & { gift_cards: { code: string } | { code: string }[] | null }) | null;
    if (!p) return;
    const code = [p.gift_cards].flat()[0]?.code;
    const firstName = p.customer_name.split(" ")[0] || "there";
    const jobs: Promise<boolean>[] = [];

    if (p.customer_email && p.method !== "free") {
      jobs.push(
        sendEmail({
          to: p.customer_email,
          replyTo: ADMIN_EMAIL,
          subject: `Receipt: ${p.description}, ${money(p.amount_cents)}`,
          html: layout({
            title: `Thank you, ${firstName}`,
            intro: "We got your payment. Here is your receipt.",
            rows: [
              ["For", p.description],
              ["Amount", money(p.amount_cents)],
              ...(code ? [["Code", code] as [string, string]] : []),
              ...(p.recipient_email ? [["Sent to", p.recipient_email] as [string, string]] : []),
            ],
            note:
              p.kind === "membership" && p.stripe_subscription_id
                ? `Your card is charged ${everyInterval(p.billing_interval)} until you cancel. To cancel, open My Membership on our website or call ${PHONE}.`
                : undefined,
          }),
        })
      );
    }
    if (code && p.recipient_email) {
      jobs.push(
        sendEmail({
          to: p.recipient_email,
          replyTo: ADMIN_EMAIL,
          subject: "You have a gift card from Crowns Enchanted",
          html: layout({
            title: "A gift for you",
            intro: p.message || (p.method === "free" ? "Ashley sent you a gift card." : `${p.customer_name || "Someone"} sent you a gift card.`),
            rows: [
              ["Amount", money(p.amount_cents)],
              ["Code", code],
            ],
            buttons: [{ label: "Book your visit", url: `${SITE}/book` }],
            note: `Show this code at your visit. Good for five years. Questions? Call ${PHONE}.`,
          }),
        })
      );
    }
    if (p.method === "card") {
      jobs.push(
        sendEmail({
          to: ADMIN_EMAIL,
          ...(p.customer_email ? { replyTo: p.customer_email } : {}),
          subject: `Paid: ${p.customer_name || "A client"}, ${money(p.amount_cents)}`,
          html: layout({
            title: `${p.customer_name || "A client"} paid you`,
            intro: "This card payment went through.",
            rows: [
              ["For", p.description],
              ["Amount", money(p.amount_cents)],
            ],
            buttons: [{ label: "Open checkout", url: `${SITE}/admin/checkout` }],
          }),
        })
      );
    }
    await Promise.all(jobs);
  } catch (err) {
    console.error("[email] notifyPayment failed:", err);
  }
}
