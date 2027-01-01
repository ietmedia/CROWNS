import { after, NextRequest, NextResponse } from "next/server";
import { stripe } from "@/lib/stripe";
import { supabaseAdmin } from "@/lib/supabase";
import { notifyBooking } from "@/lib/email";
import { DEFAULT_STATUS } from "@/lib/appointments";
import { completePayment, recordRefund, recordRenewal, syncSubscription } from "@/lib/payments";

export async function POST(request: NextRequest) {
  const body = await request.text();
  const sig = request.headers.get("stripe-signature");

  if (!sig) {
    return NextResponse.json({ error: "Missing signature" }, { status: 400 });
  }

  let event;
  try {
    event = stripe.webhooks.constructEvent(
      body,
      sig,
      process.env.STRIPE_WEBHOOK_SECRET!
    );
  } catch (err) {
    console.error("[stripe/webhook] Signature verification failed:", err);
    return NextResponse.json({ error: "Invalid signature" }, { status: 400 });
  }

  // Use admin client — webhook runs outside user session
  const supabase = supabaseAdmin();

  try {
    switch (event.type) {
      // Cards settle at once; the second event covers slower ways to pay.
      case "checkout.session.completed":
      case "checkout.session.async_payment_succeeded": {
        const session = event.data.object;
        const meta = session.metadata ?? {};
        if (session.payment_status === "unpaid") break;
        if (meta.payment_id) {
          await completePayment(meta.payment_id, session);
          break;
        }
        if (!meta.appointment_id) break; // not from this site

        const { data: updated, error } = await supabase
          .from("appointments")
          .update({
            status: "confirmed",
            payment_status: "deposit_paid",
            stripe_session_id: session.id,
          })
          .eq("id", meta.appointment_id)
          .eq("payment_status", "none") // idempotency guard — skip if already processed
          .select("id");

        if (error) {
          console.error("[stripe/webhook] Failed to update appointment:", error);
          return NextResponse.json({ error: "DB update failed" }, { status: 500 });
        }

        // 0 rows updated = webhook already processed (Stripe retry) — ack without re-sending email
        if (!updated?.length) {
          return NextResponse.json({ received: true });
        }

        // Save stripe_customer_id to clients table if present
        if (session.customer && meta.client_id) {
          await supabase
            .from("clients")
            .update({ stripe_customer_id: session.customer as string })
            .eq("id", meta.client_id);
        }

        after(() => notifyBooking(meta.appointment_id, "confirmed"));
        break;
      }
      // A deposit that was never paid gives the time back.
      case "checkout.session.expired": {
        const appointmentId = event.data.object.metadata?.appointment_id;
        if (!appointmentId) break;
        const { error } = await supabase
          .from("appointments")
          .update({ status: "cancelled", cancellation_reason: "The deposit wasn't paid" })
          .eq("id", appointmentId)
          .eq("status", DEFAULT_STATUS)
          .eq("payment_status", "none");
        if (error) throw new Error(error.message);
        break;
      }
      case "invoice.paid":
        await recordRenewal(event.data.object);
        break;
      case "customer.subscription.updated":
      case "customer.subscription.deleted":
        await syncSubscription(event.data.object.id);
        break;
      case "charge.refunded":
        await recordRefund(event.data.object);
        break;
    }
  } catch (err) {
    console.error("[stripe/webhook] Handler error:", err);
    return NextResponse.json({ error: "Handler failed" }, { status: 500 });
  }

  return NextResponse.json({ received: true });
}
