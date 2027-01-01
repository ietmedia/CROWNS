"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { stripe } from "@/lib/stripe";
import { SITE_URL } from "@/lib/site";
import { supabaseAdmin } from "@/lib/supabase";
import { getCurrentUser, syncClient } from "@/lib/current-user";
import { notifyBooking } from "@/lib/email";
import { isRangeAvailable } from "@/lib/availability";
import { getServiceAddons, getStaffForService } from "@/actions/booking-data";
import { DEFAULT_STATUS } from "@/lib/appointments";

interface BookingInput {
  serviceId: string;
  staffId: string | null;
  startTime: string;
  intakeNotes: string;
  phone: string;
  addonServiceIds?: string[];
}

const PHONE_ERROR = "Please enter a phone number with area code.";

/** The typed number, or null when it is too short or long to call. */
function cleanPhone(phone: string): string | null {
  const digits = String(phone ?? "").replace(/\D/g, "");
  return digits.length >= 10 && digits.length <= 15 ? phone.trim().slice(0, 30) : null;
}

/** Insert the chosen add-ons for an appointment. Best-effort; never blocks a booking. */
async function attachAddons(
  supabase: ReturnType<typeof supabaseAdmin>,
  appointmentId: string,
  addonServiceIds: string[] | undefined
) {
  const ids = [...new Set((addonServiceIds ?? []).filter(Boolean))];
  if (ids.length === 0) return;
  const { error } = await supabase
    .from("appointment_addons")
    .insert(ids.map((service_id) => ({ appointment_id: appointmentId, service_id })));
  if (error) console.error("[attachAddons]", error.message);
}

/**
 * Re-checks what the browser sent. Prices, deposits and names come from the
 * database, and "any stylist" is settled here so the visit lands on a calendar.
 */
async function prepareBooking(input: BookingInput) {
  const { data } = await supabaseAdmin()
    .from("services")
    .select("id, name, duration_minutes, price_cents, deposit_cents, requires_approval")
    .eq("id", input.serviceId)
    .eq("is_active", true)
    .eq("online_booking_enabled", true)
    .maybeSingle();
  const service = data as {
    id: string;
    name: string;
    duration_minutes: number;
    price_cents: number;
    deposit_cents: number;
    requires_approval: boolean | null;
  } | null;
  if (!service) return { error: "This service isn't available right now." } as const;

  // Only extras Ashley offers with this service count.
  const chosen = input.addonServiceIds?.length
    ? (await getServiceAddons(service.id)).filter((a) => input.addonServiceIds!.includes(a.id))
    : [];
  const extraMinutes = chosen.reduce((sum, a) => sum + a.duration_minutes, 0);

  const choices = input.staffId
    ? [input.staffId]
    : (await getStaffForService(service.id)).map((s) => s.id);
  for (const staffId of choices) {
    const free = await isRangeAvailable({
      start: input.startTime,
      staffIdChoice: staffId,
      serviceId: service.id,
      extraMinutes,
    });
    if (free) {
      return {
        service,
        staffId,
        addonIds: chosen.map((a) => a.id),
        endTime: new Date(
          Date.parse(input.startTime) + (service.duration_minutes + extraMinutes) * 60_000
        ).toISOString(),
        // Left empty when the service has no set price, so it still reads "Price varies".
        priceCents:
          service.price_cents > 0
            ? chosen.reduce((sum, a) => sum + a.price_cents, service.price_cents)
            : null,
        depositCents: service.requires_approval ? 0 : service.deposit_cents,
      } as const;
    }
  }
  return { error: "That time was just taken. Please pick another one." } as const;
}

export async function createBooking(input: BookingInput) {
  const user = await getCurrentUser();
  if (!user) return { error: "You must be signed in to book." };
  const phone = cleanPhone(input.phone);
  if (!phone) return { error: PHONE_ERROR };

  const prepared = await prepareBooking(input);
  if ("error" in prepared) return { error: prepared.error };
  if (prepared.depositCents > 0) return { error: "This service needs a deposit to book." };

  await syncClient(user);
  const supabase = supabaseAdmin();
  await supabase.from("clients").update({ phone }).eq("id", user.id);

  const { data: apptData, error } = await supabase
    .from("appointments")
    .insert([{
      client_id: user.id,
      staff_id: prepared.staffId,
      service_id: prepared.service.id,
      start_time: input.startTime,
      end_time: prepared.endTime,
      intake_notes: input.intakeNotes || null,
      price_cents: prepared.priceCents,
      status: DEFAULT_STATUS,
      payment_status: "none",
      booking_source: "online",
    }])
    .select("id")
    .single();

  if (error || !apptData) {
    return { error: "Failed to create booking. Please try again." };
  }

  await attachAddons(supabase, apptData.id, prepared.addonIds);
  after(() => notifyBooking(apptData.id, "requested"));

  revalidatePath("/my-appointments");
  redirect("/my-appointments?booked=1");
}

export async function createCheckoutSession(input: BookingInput) {
  const user = await getCurrentUser();
  if (!user) return { error: "You must be signed in to book." };
  const phone = cleanPhone(input.phone);
  if (!phone) return { error: PHONE_ERROR };

  const prepared = await prepareBooking(input);
  if ("error" in prepared) return { error: prepared.error };
  if (prepared.depositCents <= 0) return createBooking(input);

  await syncClient(user);
  const supabase = supabaseAdmin();
  await supabase.from("clients").update({ phone }).eq("id", user.id);

  const { data: clientRow } = await supabase
    .from("clients")
    .select("stripe_customer_id, full_name, email")
    .eq("id", user.id)
    .single();

  const client = clientRow as {
    stripe_customer_id: string | null;
    full_name: string;
    email: string;
  } | null;

  const { data: apptData, error: apptError } = await supabase
    .from("appointments")
    .insert([
      {
        client_id: user.id,
        staff_id: prepared.staffId,
        service_id: prepared.service.id,
        start_time: input.startTime,
        end_time: prepared.endTime,
        intake_notes: input.intakeNotes || null,
        price_cents: prepared.priceCents,
        status: DEFAULT_STATUS,
        payment_status: "none",
        booking_source: "online",
      },
    ])
    .select("id")
    .single();

  if (apptError || !apptData) {
    return { error: "Failed to reserve appointment slot. Please try again." };
  }

  await attachAddons(supabase, apptData.id, prepared.addonIds);

  let session;
  try {
    session = await stripe.checkout.sessions.create({
      mode: "payment",
      payment_method_types: ["card"],
      customer: client?.stripe_customer_id ?? undefined,
      customer_email: client?.stripe_customer_id
        ? undefined
        : (client?.email ?? user.email),
      line_items: [
        {
          price_data: {
            currency: "usd",
            unit_amount: prepared.depositCents,
            product_data: {
              name: `Deposit — ${prepared.service.name}`,
              description: `Appointment deposit. Remaining balance due at appointment.`,
            },
          },
          quantity: 1,
        },
      ],
      metadata: {
        client_id: user.id,
        service_id: prepared.service.id,
        staff_id: prepared.staffId,
        start_time: input.startTime,
        end_time: prepared.endTime,
        intake_notes: input.intakeNotes.slice(0, 500),
        appointment_id: apptData.id,
      },
      success_url: `${SITE_URL}/my-appointments?booked=1`,
      cancel_url: `${SITE_URL}/book`,
      // Shortest Stripe allows, so an unpaid time opens up again soon.
      expires_at: Math.floor(Date.now() / 1000) + 31 * 60,
    });
  } catch (err) {
    console.error("[createCheckoutSession] Stripe error:", err);
    await supabase.from("appointments").delete().eq("id", apptData.id);
    return { error: "Failed to create checkout. Please try again." };
  }

  if (!session.url) {
    await supabase.from("appointments").delete().eq("id", apptData.id);
    return { error: "Failed to create checkout. Please try again." };
  }

  redirect(session.url);
}
