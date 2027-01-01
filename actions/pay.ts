"use server";

import { redirect } from "next/navigation";
import type Stripe from "stripe";
import { cardPaymentsReady, stripe } from "@/lib/stripe";
import { supabaseAdmin } from "@/lib/supabase";
import { getPayment } from "@/lib/payments";
import { SITE_URL } from "@/lib/site";

/**
 * The "Pay" button on a payment link. Open to anyone holding the link, so the
 * price always comes from the saved payment, never from the browser.
 */
export async function startPayment(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  const p = await getPayment(id);
  const page = `/pay/${encodeURIComponent(id)}`;
  if (!p || p.status !== "pending" || p.method !== "card" || !cardPaymentsReady()) redirect(page);

  let url: string | null = null;
  try {
    // One open Stripe page per payment, so nobody can pay the same thing twice.
    if (p.stripe_session_id) {
      const old = await stripe.checkout.sessions.retrieve(p.stripe_session_id);
      if (old.status === "open") url = old.url;
      if (old.status === "complete") url = `${page}?done=1`;
    }
    if (!url) {
      const { data: client } = p.client_id
        ? await supabaseAdmin().from("clients").select("stripe_customer_id").eq("id", p.client_id).maybeSingle()
        : { data: null };
      const customer = client?.stripe_customer_id as string | undefined;
      const metadata = { payment_id: p.id };
      const recurring: Stripe.Checkout.SessionCreateParams.LineItem.PriceData.Recurring | undefined =
        p.kind === "membership"
          ? { interval: "month", interval_count: p.billing_interval === "quarterly" ? 3 : 1 }
          : undefined;
      const session = await stripe.checkout.sessions.create(
        {
          mode: recurring ? "subscription" : "payment",
          payment_method_types: ["card"],
          ...(customer ? { customer } : p.customer_email ? { customer_email: p.customer_email } : {}),
          line_items: [
            {
              quantity: 1,
              price_data: {
                currency: "usd",
                unit_amount: p.amount_cents,
                product_data: { name: p.description },
                ...(recurring && { recurring }),
              },
            },
          ],
          metadata,
          ...(recurring ? { subscription_data: { metadata } } : { payment_intent_data: { metadata, description: p.description } }),
          success_url: `${SITE_URL}${page}?done=1`,
          cancel_url: `${SITE_URL}${page}`,
        },
        // Two quick taps get the same Stripe page back.
        { idempotencyKey: `pay-${p.id}-${p.stripe_session_id ?? "first"}` }
      );
      const { error } = await supabaseAdmin().from("payments").update({ stripe_session_id: session.id }).eq("id", p.id);
      if (error) throw new Error(error.message);
      url = session.url;
    }
  } catch (err) {
    console.error("[pay] Stripe error:", err);
  }
  redirect(url ?? `${page}?problem=1`);
}
