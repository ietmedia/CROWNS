"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { requireAdmin } from "@/lib/current-user";
import { supabaseAdmin } from "@/lib/supabase";
import { cardPaymentsReady, stripe } from "@/lib/stripe";
import { completePayment, getPayment, nextBillingDate } from "@/lib/payments";
import { emailReady, notifyPayment, sendPaymentLink } from "@/lib/email";
import { SITE_URL } from "@/lib/site";
import { salonToday } from "@/lib/salon-time";
import {
  METHOD_LABEL,
  PAYMENT_COLUMNS,
  type Payment,
  type PaymentKind,
  type PaymentMethod,
} from "@/lib/payment-types";

export type PaymentRow = Payment & { gift_cards: { code: string }[] | { code: string } | null };

export type ChargeInput = {
  clientId: string | null;
  name: string;
  email: string;
  kind: PaymentKind;
  description: string;
  amountCents: number;
  interval: string;
  membershipId: string | null;
  recipientEmail: string;
  message: string;
  method: PaymentMethod;
};

const isEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
const payLink = (id: string) => `${SITE_URL}/pay/${id}`;

function refreshAdmin() {
  for (const p of ["checkout", "memberships", "gift-cards", "reports"]) revalidatePath(`/admin/${p}`);
}

export async function getCheckoutPage() {
  await requireAdmin();
  const { data, error } = await supabaseAdmin()
    .from("payments")
    .select(`${PAYMENT_COLUMNS}, gift_cards(code)`)
    .order("created_at", { ascending: false })
    .limit(50);
  return {
    payments: (data ?? []) as unknown as PaymentRow[],
    error: error?.message ?? null,
    cardReady: cardPaymentsReady(),
    emailReady: emailReady(),
  };
}

/**
 * Finds the client with this email, or adds them. New people go through
 * `imported_clients`, whose trigger joins them to their own login if they sign up later.
 */
async function addClient(name: string, email: string): Promise<string | null> {
  const db = supabaseAdmin();
  const norm = email.toLowerCase();
  const find = async () =>
    (await db.from("clients").select("id").ilike("email", norm.replace(/[\\%_]/g, "\\$&")).limit(1)).data?.[0]?.id ?? null;
  const existing = await find();
  if (existing) return existing;
  const { data, error } = await db
    .from("imported_clients")
    .insert([{ source: "checkout", full_name: name, email, email_norm: norm }])
    .select("id")
    .single();
  if (error || !data) return null;
  const id = await find();
  if (id) await db.from("clients").update({ admin_notes: "Added at checkout." }).eq("id", id);
  return id;
}

/** Takes a payment: a link for a card, or a record of money already in hand. */
export async function createCharge(input: ChargeInput): Promise<{ error: string } | { id: string; link: string | null }> {
  await requireAdmin();
  const kind = input.kind;
  const method = input.method;
  const free = method === "free";
  const email = input.email.trim();
  const recipient = input.recipientEmail.trim();
  const description = kind === "gift_card" ? "Gift card" : input.description.trim();

  if (!["package", "membership", "gift_card", "other"].includes(kind) || !(method in METHOD_LABEL)) {
    return { error: "Something is missing. Refresh the page and try again." };
  }
  if (!input.clientId && !input.name.trim()) return { error: "Choose a client or type a name." };
  if (kind === "membership" && !input.clientId && !email) {
    return { error: "A membership needs the client's email, so it shows in their account." };
  }
  if (!description) return { error: "Say what this payment is for." };
  if (free && kind !== "gift_card") return { error: "Only a gift card can be free." };
  if (!Number.isInteger(input.amountCents) || input.amountCents < 100 || input.amountCents > 1_000_000) {
    return { error: "The amount must be between $1 and $10,000." };
  }
  if (email && !isEmail(email)) return { error: "That client email doesn't look right." };
  if (recipient && !isEmail(recipient)) return { error: "That gift email doesn't look right." };
  if (method === "card" && !cardPaymentsReady()) {
    return { error: "Card payments turn on once the Stripe sign-up is finished." };
  }

  const db = supabaseAdmin();
  let name = input.name.trim();
  let customerEmail = email;
  const clientId = input.clientId ?? (kind === "membership" ? await addClient(name, email) : null);
  if (kind === "membership" && !clientId) return { error: "That client didn't save. Please try again." };
  if (clientId) {
    const { data: client } = await db.from("clients").select("full_name, email").eq("id", clientId).maybeSingle();
    if (!client) return { error: "That client wasn't found." };
    name = client.full_name;
    customerEmail = email || client.email || "";
  }

  const { data, error } = await db
    .from("payments")
    .insert([
      {
        client_id: clientId,
        customer_name: name,
        customer_email: customerEmail,
        kind,
        description: description.slice(0, 200),
        // A free card is still worth its amount; the report leaves it out.
        amount_cents: input.amountCents,
        billing_interval: kind === "membership" ? (input.interval === "quarterly" ? "quarterly" : "monthly") : null,
        membership_id: kind === "membership" ? input.membershipId : null,
        recipient_email: kind === "gift_card" ? recipient || null : null,
        message: kind === "gift_card" ? input.message.trim().slice(0, 500) || null : null,
        method,
      },
    ])
    .select("id")
    .single();
  if (error || !data) return { error: "That didn't save. Please try again." };

  if (method !== "card") {
    try {
      await completePayment(data.id);
    } catch (err) {
      console.error("[checkout] could not complete payment:", err);
      await db.from("payments").delete().eq("id", data.id).eq("status", "pending");
      return { error: "That didn't save. Please try again." };
    }
  }
  refreshAdmin();
  return { id: data.id, link: method === "card" ? payLink(data.id) : null };
}

export async function emailPaymentLink(id: string) {
  await requireAdmin();
  const p = await getPayment(id);
  if (!p || p.status !== "pending") return { error: "This payment is no longer waiting." };
  if (!p.customer_email) return { error: "This client has no email saved." };
  return (await sendPaymentLink(p, payLink(id))) ? { success: true } : { error: "The email didn't send. Copy the link instead." };
}

/** Withdraws a link that hasn't been paid. */
export async function cancelPayment(id: string) {
  await requireAdmin();
  const p = await getPayment(id);
  if (!p || p.status !== "pending") return { error: "This payment is no longer waiting." };
  if (p.stripe_session_id) {
    try {
      const session = await stripe.checkout.sessions.retrieve(p.stripe_session_id);
      if (session.status === "complete") return { error: "The client just paid this. Refresh the page." };
      if (session.status === "open") await stripe.checkout.sessions.expire(session.id);
    } catch (err) {
      console.error("[checkout] could not close the payment page:", err);
      return { error: "Stripe didn't answer. Please try again." };
    }
  }
  const { error } = await supabaseAdmin().from("payments").update({ status: "cancelled" }).eq("id", id).eq("status", "pending");
  if (error) return { error: error.message };
  refreshAdmin();
  return { success: true };
}

/** The next payment of a membership that isn't charged by card. */
export async function recordMembershipPayment(id: string, method: "cash" | "other") {
  await requireAdmin();
  if (method !== "cash" && method !== "other") return { error: "Choose how they paid." };
  const db = supabaseAdmin();
  const { data } = await db
    .from("client_memberships")
    .select("id, client_id, membership_id, plan_name, price_cents, billing_interval, stripe_subscription_id, status, next_billing_date, clients(full_name, email)")
    .eq("id", id)
    .maybeSingle();
  const m = data as unknown as {
    client_id: string;
    membership_id: string | null;
    plan_name: string | null;
    price_cents: number | null;
    billing_interval: string | null;
    stripe_subscription_id: string | null;
    status: string;
    next_billing_date: string | null;
    clients: { full_name: string; email: string } | null;
  } | null;
  if (!m || m.status === "cancelled" || m.stripe_subscription_id || m.price_cents === null) {
    return { error: "This membership can't take a payment here." };
  }
  const from = m.next_billing_date ?? salonToday();
  // Moving the date first, only from the date we read, keeps a double click from counting twice.
  const { data: moved, error: dateError } = await db
    .from("client_memberships")
    .update({ next_billing_date: nextBillingDate(from, m.billing_interval), status: "active" })
    .eq("id", id)
    .eq("next_billing_date", from)
    .select("id");
  if (dateError || !moved?.length) return { error: "That didn't save. Refresh and try again." };
  const { data: saved, error } = await db.from("payments").insert([
    {
      client_id: m.client_id,
      customer_name: m.clients?.full_name ?? "",
      customer_email: m.clients?.email ?? "",
      kind: "membership",
      description: m.plan_name ?? "Membership",
      amount_cents: m.price_cents,
      billing_interval: m.billing_interval,
      membership_id: m.membership_id,
      method,
      status: "paid",
      paid_at: new Date().toISOString(),
    },
  ]).select("id").single();
  if (error || !saved) {
    await db.from("client_memberships").update({ next_billing_date: from }).eq("id", id);
    return { error: "That didn't save. Please try again." };
  }
  after(() => notifyPayment(saved.id));
  refreshAdmin();
  return { success: true };
}
