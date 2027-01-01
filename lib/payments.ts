import "server-only";
import type Stripe from "stripe";
import { after } from "next/server";
import { stripe } from "@/lib/stripe";
import { supabaseAdmin } from "@/lib/supabase";
import { salonToday } from "@/lib/salon-time";
import { notifyPayment } from "@/lib/email";
import { PAYMENT_COLUMNS, type Payment } from "@/lib/payment-types";

const idOf = (v: string | { id: string } | null | undefined) =>
  typeof v === "string" ? v : (v?.id ?? null);

/** Throws on a database error so Stripe sends the event again. */
function check(error: { message: string } | null) {
  if (error) throw new Error(error.message);
}

export async function getPayment(id: string): Promise<Payment | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { data, error } = await supabaseAdmin()
    .from("payments")
    .select(PAYMENT_COLUMNS)
    .eq("id", id)
    .maybeSingle();
  check(error);
  return data as unknown as Payment | null;
}

function generateCode() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(12));
  return Array.from(bytes, (b, i) => (i && i % 4 === 0 ? "-" : "") + chars[b % chars.length]).join("");
}

/** "2027-01-31" plus one month is "2027-02-28", never March. */
export function nextBillingDate(from: string, interval: string | null): string {
  const [y, m, d] = from.split("-").map(Number);
  const months = interval === "quarterly" ? 3 : 1;
  const last = new Date(Date.UTC(y, m - 1 + months + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + months, Math.min(d, last))).toISOString().slice(0, 10);
}

const periodEnd = (sub: Stripe.Subscription) => {
  const end = sub.items.data[0]?.current_period_end;
  return end ? new Date(end * 1000).toISOString().slice(0, 10) : null;
};

/**
 * Marks a payment paid and hands over what was bought. Stripe repeats events
 * and the thank-you page checks too, so every step is safe to run again; only
 * the run that flips the status sends the emails.
 */
export async function completePayment(id: string, session?: Stripe.Checkout.Session): Promise<boolean> {
  const p = await getPayment(id);
  if (!p || p.status === "paid" || p.status === "refunded") return false;
  const db = supabaseAdmin();
  const subscriptionId = idOf(session?.subscription);

  if (p.kind === "gift_card") {
    // US law: a gift card someone paid for must last at least five years.
    const expires = new Date();
    expires.setFullYear(expires.getFullYear() + 5);
    const { error } = await db.from("gift_cards").upsert(
      [
        {
          payment_id: p.id,
          code: generateCode(),
          amount_cents: p.amount_cents,
          balance_cents: p.amount_cents,
          purchased_by: p.client_id,
          recipient_email: p.recipient_email,
          message: p.message,
          expires_at: expires.toISOString(),
        },
      ],
      { onConflict: "payment_id", ignoreDuplicates: true }
    );
    check(error);
  }

  if (p.kind === "membership" && p.client_id) {
    const next = subscriptionId
      ? periodEnd(await stripe.subscriptions.retrieve(subscriptionId))
      : nextBillingDate(salonToday(), p.billing_interval);
    const { error } = await db.from("client_memberships").upsert(
      [
        {
          payment_id: p.id,
          client_id: p.client_id,
          membership_id: p.membership_id,
          plan_name: p.description,
          price_cents: p.amount_cents,
          billing_interval: p.billing_interval,
          stripe_subscription_id: subscriptionId,
          status: "active",
          next_billing_date: next,
        },
      ],
      { onConflict: "payment_id", ignoreDuplicates: true }
    );
    check(error);
  }

  const customerId = idOf(session?.customer);
  if (customerId && p.client_id) {
    const { error } = await db.from("clients").update({ stripe_customer_id: customerId }).eq("id", p.client_id);
    check(error);
  }

  const { data, error } = await db
    .from("payments")
    .update({
      status: "paid",
      paid_at: new Date().toISOString(),
      ...(session && {
        stripe_session_id: session.id,
        stripe_payment_intent_id: idOf(session.payment_intent),
        stripe_invoice_id: idOf(session.invoice),
        stripe_subscription_id: subscriptionId,
        // Someone walking in without an email types one on Stripe's page.
        ...(!p.customer_email && session.customer_details?.email
          ? { customer_email: session.customer_details.email }
          : {}),
      }),
    })
    .eq("id", p.id)
    .in("status", ["pending", "cancelled"])
    .select("id");
  check(error);
  if (!data?.length) return false;
  after(() => notifyPayment(p.id));
  return true;
}

/** Copies a membership's current state from Stripe, whatever order events arrive in. */
export async function syncSubscription(subscriptionId: string) {
  const sub = await stripe.subscriptions.retrieve(subscriptionId);
  const status = ["canceled", "incomplete_expired", "unpaid"].includes(sub.status)
    ? "cancelled"
    : sub.status === "past_due"
      ? "past_due"
      : "active";
  const { error } = await supabaseAdmin()
    .from("client_memberships")
    .update({ status, next_billing_date: status === "cancelled" ? null : periodEnd(sub) })
    .eq("stripe_subscription_id", subscriptionId);
  check(error);
}

/** A membership's automatic charge went through. The first one is recorded at checkout. */
export async function recordRenewal(invoice: Stripe.Invoice) {
  const subscriptionId = idOf(invoice.parent?.subscription_details?.subscription);
  if (!subscriptionId || invoice.billing_reason === "subscription_create") return;
  const db = supabaseAdmin();
  const { data, error } = await db
    .from("client_memberships")
    .select("client_id, membership_id, plan_name, billing_interval, clients(full_name, email)")
    .eq("stripe_subscription_id", subscriptionId)
    .maybeSingle();
  check(error);
  const m = data as unknown as {
    client_id: string;
    membership_id: string | null;
    plan_name: string | null;
    billing_interval: string | null;
    clients: { full_name: string; email: string } | null;
  } | null;
  if (!m) return; // not one of ours

  await syncSubscription(subscriptionId);
  if (invoice.amount_paid <= 0) return;
  const { data: added, error: insertError } = await db
    .from("payments")
    .upsert(
      [
        {
          client_id: m.client_id,
          customer_name: m.clients?.full_name ?? "",
          customer_email: m.clients?.email ?? "",
          kind: "membership",
          description: m.plan_name ?? "Membership",
          amount_cents: invoice.amount_paid,
          billing_interval: m.billing_interval,
          membership_id: m.membership_id,
          method: "card",
          status: "paid",
          paid_at: new Date().toISOString(),
          stripe_invoice_id: invoice.id,
          stripe_subscription_id: subscriptionId,
        },
      ],
      { onConflict: "stripe_invoice_id", ignoreDuplicates: true }
    )
    .select("id");
  check(insertError);
  if (added?.[0]) after(() => notifyPayment(added[0].id));
}

/** A refund made in Stripe. A fully refunded gift card can't be spent any more. */
export async function recordRefund(charge: Stripe.Charge) {
  const intent = idOf(charge.payment_intent);
  if (!intent) return;
  const db = supabaseAdmin();
  const change = {
    refunded_cents: charge.amount_refunded,
    ...(charge.refunded ? { status: "refunded" } : {}),
  };
  const byIntent = await db
    .from("payments")
    .update(change)
    .eq("stripe_payment_intent_id", intent)
    .select("id, kind");
  check(byIntent.error);
  let rows = byIntent.data ?? [];
  if (!rows.length) {
    // Membership charges hang off an invoice instead.
    const links = await stripe.invoicePayments.list({
      payment: { type: "payment_intent", payment_intent: intent },
      limit: 1,
    });
    const invoiceId = idOf(links.data[0]?.invoice);
    if (!invoiceId) return;
    const byInvoice = await db.from("payments").update(change).eq("stripe_invoice_id", invoiceId).select("id, kind");
    check(byInvoice.error);
    rows = byInvoice.data ?? [];
  }
  if (charge.refunded && rows[0]?.kind === "gift_card") {
    const { error } = await db.from("gift_cards").update({ balance_cents: 0 }).eq("payment_id", rows[0].id);
    check(error);
  }
}

/** Stops future charges. True once Stripe agrees nothing more will be taken. */
export async function stopSubscription(subscriptionId: string | null): Promise<boolean> {
  if (!subscriptionId) return true;
  try {
    await stripe.subscriptions.cancel(subscriptionId);
    return true;
  } catch (err) {
    try {
      return (await stripe.subscriptions.retrieve(subscriptionId)).status === "canceled";
    } catch {
      console.error("[payments] could not cancel subscription:", err);
      return false;
    }
  }
}
