export const dynamic = "force-dynamic";

import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { startPayment } from "@/actions/pay";
import PayButton from "@/components/client/PayButton";
import { completePayment, getPayment } from "@/lib/payments";
import { everyInterval, money } from "@/lib/payment-types";
import { stripe } from "@/lib/stripe";
import { supabaseAdmin } from "@/lib/supabase";

export const metadata: Metadata = {
  title: "Your payment | Crowns Enchanted",
  robots: { index: false, follow: false },
};

export default async function PayPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ done?: string; problem?: string }>;
}) {
  const { id } = await params;
  const { done, problem } = await searchParams;
  let payment = await getPayment(id);
  if (!payment || payment.method !== "card") notFound();

  // Back from Stripe: ask it directly, in case its own message is still on the way.
  if (done && payment.status === "pending" && payment.stripe_session_id) {
    try {
      const session = await stripe.checkout.sessions.retrieve(payment.stripe_session_id);
      if (session.payment_status === "paid" && session.metadata?.payment_id === payment.id) {
        await completePayment(payment.id, session);
        // Not read again: Next.js remembers a repeated read within one page load.
        payment = { ...payment, status: "paid" };
      }
    } catch (err) {
      console.error("[pay] could not confirm with Stripe:", err);
    }
  }

  const paid = payment.status === "paid";
  const recurring = payment.kind === "membership";
  const { data: card } =
    paid && payment.kind === "gift_card"
      ? await supabaseAdmin().from("gift_cards").select("code").eq("payment_id", payment.id).maybeSingle()
      : { data: null };

  return (
    <div className="min-h-screen bg-background flex flex-col items-center px-6 py-12">
      <p className="font-display text-2xl text-gradient-gold mb-8">Crowns Enchanted</p>
      <main className="glass-gold rounded-2xl p-8 w-full max-w-md text-center">
        {paid ? (
          <>
            <h1 className="font-display text-3xl text-text-primary mb-2">Thank you</h1>
            <p className="text-text-secondary">
              Your payment of {money(payment.amount_cents)} for {payment.description} went through.
            </p>
            {recurring && (
              <p className="text-text-secondary text-sm mt-3">
                Your card is charged {everyInterval(payment.billing_interval)} until you cancel.
              </p>
            )}
            {card && (
              <div className="mt-6">
                <p className="text-text-secondary text-sm mb-1">Gift card code</p>
                <p className="font-mono text-gold text-xl tracking-widest">{card.code}</p>
              </div>
            )}
          </>
        ) : payment.status === "pending" ? (
          <>
            <h1 className="font-display text-3xl text-text-primary mb-2">{payment.description}</h1>
            <p className="text-gold text-3xl font-display">{money(payment.amount_cents)}</p>
            {recurring && (
              <p className="text-text-secondary text-sm mt-2">
                Charged to your card today and {everyInterval(payment.billing_interval)} after that, until you cancel.
              </p>
            )}
            {done ? (
              <p className="text-text-secondary mt-6">
                Your payment is being confirmed. Refresh this page in a minute.
              </p>
            ) : (
              <form action={startPayment} className="mt-8">
                <input type="hidden" name="id" value={payment.id} />
                <PayButton />
                <p className="text-text-secondary text-xs mt-4">You&rsquo;ll pay on Stripe&rsquo;s secure page.</p>
              </form>
            )}
            {problem && (
              <p role="alert" className="text-error text-sm mt-4">
                The payment page didn&rsquo;t open. Please try again.
              </p>
            )}
          </>
        ) : (
          <>
            <h1 className="font-display text-3xl text-text-primary mb-2">
              {payment.status === "refunded" ? "This payment was refunded" : "This link is closed"}
            </h1>
            <p className="text-text-secondary">Nothing is owed here.</p>
          </>
        )}
      </main>
      <p className="text-text-secondary text-sm mt-8">
        Questions? Call or text{" "}
        <a href="tel:470-495-8894" className="text-gold">
          470-495-8894
        </a>
      </p>
    </div>
  );
}
