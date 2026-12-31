"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { notifyBooking } from "@/lib/email";
import { supabaseAdmin } from "@/lib/supabase";
import { getCurrentUser } from "@/lib/current-user";
import { isUpcomingClientFacing } from "@/lib/appointments";

export async function getMyAppointments() {
  const supabase = supabaseAdmin();
  const user = await getCurrentUser();

  if (!user) return { data: null, error: "Not authenticated" };

  const { data, error } = await supabase
    .from("appointments")
    .select(
      `
      id, status, payment_status, start_time, end_time, intake_notes, created_at, price_cents,
      services(id, name, duration_minutes, price_cents, deposit_cents, requires_intake, price_is_from),
      appointment_addons(services(name)),
      staff(id, name, role, avatar_url),
      reviews(id),
      intake_forms(id, signed_at)
    `
    )
    .eq("client_id", user.id)
    .order("start_time", { ascending: false });

  return { data, error: error?.message ?? null };
}

export async function cancelAppointment(id: string, reason: string) {
  const supabase = supabaseAdmin();
  const user = await getCurrentUser();

  if (!user) return { error: "Not authenticated" };

  const { data: appt } = await supabase
    .from("appointments")
    .select("client_id, start_time, status")
    .eq("id", id)
    .single();

  if (!appt || (appt as { client_id: string }).client_id !== user.id) {
    return { error: "Appointment not found." };
  }

  const status = (appt as { status: string }).status;
  if (!isUpcomingClientFacing(status)) {
    return { error: "This appointment cannot be cancelled." };
  }

  const { data: settings } = await supabase
    .from("settings")
    .select("cancellation_policy_hours")
    .limit(1)
    .single();

  const policyHours =
    (settings as { cancellation_policy_hours: number } | null)
      ?.cancellation_policy_hours ?? 24;
  const startTime = (appt as { start_time: string }).start_time;
  const hoursUntil =
    (new Date(startTime).getTime() - Date.now()) / (1000 * 60 * 60);

  if (hoursUntil < policyHours) {
    return {
      error: `Cancellations must be made at least ${policyHours} hours before the appointment.`,
    };
  }

  const { error } = await supabase
    .from("appointments")
    .update({
      status: "cancelled",
      cancellation_reason: reason || "Client cancelled",
      updated_at: new Date().toISOString(),
    })
    .eq("id", id)
    .eq("client_id", user.id);

  if (error) return { error: "Failed to cancel. Please try again." };
  after(() => notifyBooking(id, "cancelled_by_client"));

  revalidatePath("/my-appointments");
  return { success: true };
}
