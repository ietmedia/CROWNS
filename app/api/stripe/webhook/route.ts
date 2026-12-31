import { after, NextRequest, NextResponse } from "next/server";
import { stripe } from "@/lib/stripe";
import { supabaseAdmin } from "@/lib/supabase";
import { notifyBooking } from "@/lib/email";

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
    if (event.type === "checkout.session.completed") {
      const session = event.data.object;
      const meta = session.metadata ?? {};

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
    }

    if (event.type === "invoice.payment_succeeded") {
      // Membership and booth rent renewals — handled in Phase 8 / Phase 7
    }
  } catch (err) {
    console.error("[stripe/webhook] Handler error:", err);
    return NextResponse.json({ error: "Handler failed" }, { status: 500 });
  }

  return NextResponse.json({ received: true });
}
