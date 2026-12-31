"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { notifyBooking } from "@/lib/email";
import { requireAdmin } from "@/lib/current-user";
import { supabaseAdmin } from "@/lib/supabase";
import { averageRating, getAllReviews } from "@/lib/reviews";
import { stripe } from "@/lib/stripe";
import { addDays, salonInstant, salonToday } from "@/lib/salon-time";
import { computeOpenSlots, isRangeAvailable, type Slot } from "@/lib/availability";
import { countsAsRevenue, UPDATABLE_STATUSES, appointmentPrice } from "@/lib/appointments";

/**
 * Strips characters that are significant in PostgREST's `.or()` / filter grammar
 * (comma, parens, quotes, backslash) plus the `ilike` wildcards, so a search
 * term like "Doe, Jane" can't break the filter or match unexpectedly.
 */
function likeTerm(raw: string): string {
  return `%${raw.replace(/[,()"'\\%_*]/g, " ").trim()}%`;
}

// ─── Admin Create Booking (walk-in or existing client) ───────────────────────

export async function getAdminBookingFormData() {
  await requireAdmin();
  const supabase = supabaseAdmin();
  const [servicesResult, staffResult, settingsResult] = await Promise.all([
    supabase
      .from("services")
      .select("id, name, category, duration_minutes, price_cents, deposit_cents")
      .eq("is_active", true)
      .order("sort_order", { nullsFirst: false })
      .order("name"),
    supabase
      .from("staff")
      .select("id, name")
      .eq("is_active", true)
      .order("name"),
    supabase.from("settings").select("open_time, close_time, slot_interval_minutes").limit(1).single(),
  ]);
  return {
    services: (servicesResult.data ?? []) as { id: string; name: string; category: string; duration_minutes: number; price_cents: number; deposit_cents: number }[],
    staff: (staffResult.data ?? []) as { id: string; name: string }[],
    settings: (settingsResult.data ?? { open_time: "09:00", close_time: "18:00", slot_interval_minutes: 30 }) as { open_time: string; close_time: string; slot_interval_minutes: number },
  };
}

/**
 * Bookable slots for the admin "+ New booking" flow. Same engine as the public
 * site (`computeOpenSlots`) so the two never disagree. `staffId === null` means
 * "any qualified stylist".
 */
export async function getAdminAvailableSlots(
  date: string,
  serviceId: string,
  staffId: string | null
): Promise<Slot[]> {
  await requireAdmin();
  return computeOpenSlots({
    date,
    staffIdChoice: staffId ?? "any",
    serviceId,
  });
}

export async function searchClients(query: string) {
  await requireAdmin();
  const supabase = supabaseAdmin();
  const s = likeTerm(query);
  const { data } = await supabase
    .from("clients")
    .select("id, full_name, email, phone")
    .or(`full_name.ilike.${s},email.ilike.${s},phone.ilike.${s}`)
    .limit(8)
    .order("full_name");
  return (data ?? []) as { id: string; full_name: string; email: string; phone: string | null }[];
}

export async function createAdminBooking(input: {
  clientId?: string;
  guestName?: string;
  guestPhone?: string;
  guestEmail?: string;
  serviceId: string;
  staffId: string | null;
  startTime: string;
  endTime: string;
  notes?: string;
  bookingSource?: string;
}) {
  await requireAdmin();
  if (!input.clientId && !input.guestName?.trim()) {
    return { error: "Client or guest name is required." };
  }

  const supabase = supabaseAdmin();
  const { data: created, error } = await supabase.from("appointments").insert([{
    client_id: input.clientId ?? null,
    guest_name: input.guestName?.trim() ?? null,
    guest_phone: input.guestPhone?.trim() ?? null,
    guest_email: input.guestEmail?.trim() ?? null,
    service_id: input.serviceId,
    staff_id: input.staffId,
    start_time: input.startTime,
    end_time: input.endTime,
    intake_notes: input.notes?.trim() ?? null,
    status: "confirmed",
    payment_status: "none",
    booking_source: input.bookingSource || "admin",
  }]).select("id").single();

  if (error) return { error: `Failed to create booking: ${error.message}` };
  after(() => notifyBooking(created.id, "confirmed"));

  revalidatePath("/admin/dashboard");
  revalidatePath("/admin/bookings");
  revalidatePath("/admin/calendar");
  return { success: true };
}

// ─── Stats for Dashboard ─────────────────────────────────────────────────────

export async function getAdminStats() {
  await requireAdmin();
  const supabase = supabaseAdmin();
  const todayStart = salonInstant(salonToday(), 0);
  const todayEnd = salonInstant(addDays(salonToday(), 1), 0);

  const [apptResult, clientResult, reviewResult] = await Promise.all([
    supabase
      .from("appointments")
      .select(`
        id, status, payment_status, start_time, end_time, guest_name, guest_phone,
        clients(id, full_name, phone),
        staff(id, name),
        price_cents, services(id, name, price_cents, deposit_cents, duration_minutes)
      `)
      .gte("start_time", todayStart)
      .lt("start_time", todayEnd)
      .order("start_time"),
    supabase
      .from("clients")
      .select("id", { count: "exact", head: true }),
    getAllReviews(),
  ]);

  const todayAppointments = (apptResult.data ?? []) as unknown as Array<{
    id: string;
    status: string;
    payment_status: string;
    start_time: string;
    end_time: string;
    guest_name: string | null;
    guest_phone: string | null;
    clients: { id: string; full_name: string; phone: string | null } | null;
    staff: { id: string; name: string } | null;
    price_cents: number | null;
    services: {
      id: string;
      name: string;
      price_cents: number;
      deposit_cents: number;
      duration_minutes: number;
    } | null;
  }>;

  const todayRevenueCents = todayAppointments
    .filter((a) => countsAsRevenue(a.status))
    .reduce((sum, a) => {
      if (a.payment_status === "fully_paid") return sum + appointmentPrice(a);
      if (a.payment_status === "deposit_paid") return sum + (a.services?.deposit_cents ?? 0);
      return sum;
    }, 0);

  return {
    todayCount: todayAppointments.length,
    todayRevenueCents,
    totalClients: clientResult.count ?? 0,
    avgRating: averageRating(reviewResult),
    todayAppointments,
  };
}

// ─── Appointments for the calendar (any range, optional staff filter) ─────────

export type CalendarAppointment = {
  id: string;
  status: string;
  start_time: string;
  end_time: string;
  booking_source: string | null;
  admin_notes: string | null;
  intake_notes: string | null;
  payment_status: string;
  guest_name: string | null;
  guest_phone: string | null;
  guest_email: string | null;
  clients: { id: string; full_name: string; phone: string | null } | null;
  staff: { id: string; name: string; avatar_url: string | null } | null;
  price_cents: number | null;
  services: {
    id: string;
    name: string;
    duration_minutes: number;
    price_cents: number;
  } | null;
  appointment_addons: { services: { name: string } | null }[] | null;
  reviews: { id: string }[] | null;
  intake_forms: { id: string; signed_at: string | null }[] | null;
};

/**
 * Appointments whose start falls in [rangeStartISO, rangeEndISO). Cancelled ones
 * are included (the calendar greys them) — filter client-side if unwanted.
 */
export async function getCalendarAppointments(
  rangeStartISO: string,
  rangeEndISO: string,
  staffId?: string
): Promise<{ data: CalendarAppointment[]; error: string | null }> {
  await requireAdmin();
  const supabase = supabaseAdmin();
  let query = supabase
    .from("appointments")
    .select(`
      id, status, start_time, end_time, booking_source,
      admin_notes, intake_notes, payment_status,
      guest_name, guest_phone, guest_email,
      clients(id, full_name, phone),
      staff(id, name, avatar_url),
      price_cents, services(id, name, duration_minutes, price_cents),
      appointment_addons(services(name)),
      reviews(id),
      intake_forms(id, signed_at)
    `)
    .gte("start_time", rangeStartISO)
    .lt("start_time", rangeEndISO)
    .order("start_time");

  if (staffId) query = query.eq("staff_id", staffId);

  const { data, error } = await query;
  return {
    data: (data ?? []) as unknown as CalendarAppointment[],
    error: error?.message ?? null,
  };
}

/** Update the internal (admin-only) note on an appointment. */
export async function updateAppointmentAdminNotes(id: string, notes: string) {
  await requireAdmin();
  const supabase = supabaseAdmin();
  const { error } = await supabase
    .from("appointments")
    .update({ admin_notes: notes.trim() || null, updated_at: new Date().toISOString() })
    .eq("id", id);
  if (error) return { error: "Failed to save note." };
  revalidatePath("/admin/calendar");
  revalidatePath("/admin/bookings");
  return { success: true };
}

// ─── Blocked time / personal tasks ──────────────────────────────────────────

export type BlockedTimeRow = {
  id: string;
  staff_id: string | null;
  start_time: string;
  end_time: string;
  reason: string | null;
};

/** Blocked-time entries overlapping [rangeStartISO, rangeEndISO). */
export async function getBlockedTime(
  rangeStartISO: string,
  rangeEndISO: string,
  staffId?: string
): Promise<BlockedTimeRow[]> {
  await requireAdmin();
  const supabase = supabaseAdmin();
  let q = supabase
    .from("blocked_time")
    .select("id, staff_id, start_time, end_time, reason")
    .lt("start_time", rangeEndISO)
    .gt("end_time", rangeStartISO)
    .order("start_time");
  if (staffId) q = q.or(`staff_id.eq.${staffId},staff_id.is.null`);
  const { data } = await q;
  return (data ?? []) as BlockedTimeRow[];
}

export async function createBlockedTime(input: {
  staffId: string | null;
  startTime: string;
  endTime: string;
  reason?: string;
}) {
  await requireAdmin();
  if (new Date(input.endTime) <= new Date(input.startTime)) {
    return { error: "End must be after start." };
  }
  const supabase = supabaseAdmin();
  const { error } = await supabase.from("blocked_time").insert([
    {
      staff_id: input.staffId,
      start_time: input.startTime,
      end_time: input.endTime,
      reason: input.reason?.trim() || null,
    },
  ]);
  if (error) return { error: `Failed to block time: ${error.message}` };
  revalidatePath("/admin/calendar");
  return { success: true };
}

export async function deleteBlockedTime(id: string) {
  await requireAdmin();
  const supabase = supabaseAdmin();
  const { error } = await supabase.from("blocked_time").delete().eq("id", id);
  if (error) return { error: "Failed to remove block." };
  revalidatePath("/admin/calendar");
  return { success: true };
}

/**
 * Move an appointment to a new time (and optionally stylist). Re-checks the slot
 * against the shared availability engine so the calendar can't create a clash.
 */
export async function rescheduleAppointment(input: {
  id: string;
  startTime: string;
  endTime: string;
  staffId?: string | null;
}) {
  await requireAdmin();
  const supabase = supabaseAdmin();

  const { data: appt } = await supabase
    .from("appointments")
    .select("id, service_id, staff_id, start_time, end_time")
    .eq("id", input.id)
    .maybeSingle();
  if (!appt) return { error: "Appointment not found." };

  const row = appt as { service_id: string; staff_id: string | null; start_time: string; end_time: string };
  const targetStaff =
    input.staffId !== undefined ? input.staffId : row.staff_id;

  const ok = await isRangeAvailable({
    start: input.startTime,
    staffIdChoice: targetStaff ?? "any",
    serviceId: row.service_id,
    ignoreAppointmentId: input.id,
    durationMinutes: (Date.parse(input.endTime) - Date.parse(input.startTime)) / 60_000,
  });
  if (!ok) return { error: "That time isn't free for this stylist." };

  const { error } = await supabase
    .from("appointments")
    .update({
      start_time: input.startTime,
      end_time: input.endTime,
      staff_id: targetStaff,
      updated_at: new Date().toISOString(),
    })
    .eq("id", input.id);
  if (error) return { error: "Failed to reschedule." };
  if (new Date(row.start_time).getTime() !== new Date(input.startTime).getTime()) {
    after(() => notifyBooking(input.id, "rescheduled"));
  }

  revalidatePath("/admin/calendar");
  revalidatePath("/admin/bookings");
  revalidatePath("/admin/dashboard");
  return { success: true };
}

// ─── All appointments (bookings table with filters) ───────────────────────────

export async function getAdminAppointments(filters: {
  status?: string;
  staff_id?: string;
  date_from?: string;
  date_to?: string;
  page?: number;
}) {
  await requireAdmin();
  const supabase = supabaseAdmin();
  const page = Math.max(1, filters.page ?? 1);
  const limit = 20;
  const offset = (page - 1) * limit;

  let query = supabase
    .from("appointments")
    .select(
      `
      id, status, payment_status, start_time, end_time, created_at,
      guest_name, guest_phone, booking_source, admin_notes, intake_notes,
      clients(id, full_name, email, phone),
      staff(id, name),
      price_cents, services(id, name, price_cents, deposit_cents),
      appointment_addons(services(name))
    `,
      { count: "exact" }
    )
    .order("start_time", { ascending: false })
    .range(offset, offset + limit - 1);

  if (filters.status && filters.status !== "all") {
    query = query.eq("status", filters.status);
  }
  if (filters.staff_id) {
    query = query.eq("staff_id", filters.staff_id);
  }
  if (filters.date_from) {
    query = query.gte("start_time", salonInstant(filters.date_from, 0));
  }
  if (filters.date_to) {
    query = query.lt("start_time", salonInstant(addDays(filters.date_to, 1), 0));
  }

  const { data, count, error } = await query;
  return {
    data: data ?? [],
    total: count ?? 0,
    page,
    totalPages: Math.ceil((count ?? 0) / limit),
    error: error?.message ?? null,
  };
}

// ─── Get staff list (for filter dropdown) ────────────────────────────────────

export async function getActiveStaff() {
  await requireAdmin();
  const supabase = supabaseAdmin();
  const { data } = await supabase
    .from("staff")
    .select("id, name, avatar_url, working_hours")
    .eq("is_active", true)
    .order("name");
  return (data ?? []) as {
    id: string;
    name: string;
    avatar_url: string | null;
    working_hours: Record<string, [string, string][]>;
  }[];
}

// ─── Update appointment status (inline, no-show excluded — use chargeNoShow) ─

export async function updateAppointmentStatus(id: string, status: string) {
  await requireAdmin();
  if (!(UPDATABLE_STATUSES as string[]).includes(status)) {
    return { error: "Invalid status." };
  }

  const supabase = supabaseAdmin();
  const { data: before } = await supabase
    .from("appointments")
    .select("status")
    .eq("id", id)
    .maybeSingle();
  const { error } = await supabase
    .from("appointments")
    .update({ status, updated_at: new Date().toISOString() })
    .eq("id", id);

  if (error) return { error: "Failed to update status." };

  const from = before?.status;
  if (status === "cancelled" && from !== "cancelled") {
    after(() => notifyBooking(id, "cancelled_by_salon"));
  } else if (
    (status === "accepted" || status === "confirmed") &&
    (from === "requested" || from === "awaiting_confirmation")
  ) {
    after(() => notifyBooking(id, "confirmed"));
  }

  revalidatePath("/admin/dashboard");
  revalidatePath("/admin/bookings");
  revalidatePath("/admin/calendar");
  return { success: true };
}

// ─── Feature 15: Client List (CRM) ───────────────────────────────────────────

export async function getClients(filters: {
  search?: string;
  page?: number;
}) {
  await requireAdmin();
  const supabase = supabaseAdmin();
  const page = Math.max(1, filters.page ?? 1);
  const limit = 20;
  const offset = (page - 1) * limit;

  let query = supabase
    .from("clients")
    .select("id, full_name, email, phone, preferred_channel, created_at", { count: "exact" })
    .order("created_at", { ascending: false })
    .range(offset, offset + limit - 1);

  if (filters.search) {
    const s = likeTerm(filters.search);
    query = query.or(`full_name.ilike.${s},email.ilike.${s},phone.ilike.${s}`);
  }

  const { data, count, error } = await query;
  return {
    data: (data ?? []) as unknown as Array<{
      id: string;
      full_name: string;
      email: string;
      phone: string | null;
      preferred_channel: string;
      created_at: string;
    }>,
    total: count ?? 0,
    page,
    totalPages: Math.ceil((count ?? 0) / limit),
    error: error?.message ?? null,
  };
}

// ─── Feature 16: Client Profile ───────────────────────────────────────────────

export async function getClientProfile(id: string) {
  await requireAdmin();
  const supabase = supabaseAdmin();

  const [clientResult, apptResult, reviewResult, intakeResult] = await Promise.all([
    supabase
      .from("clients")
      .select(`
        id, full_name, email, phone, preferred_channel,
        admin_notes, stripe_customer_id, created_at, updated_at,
        staff(id, name)
      `)
      .eq("id", id)
      .single(),
    supabase
      .from("appointments")
      .select(`
        id, status, start_time, payment_status, booking_source,
        price_cents, services(id, name, price_cents),
        staff(id, name)
      `)
      .eq("client_id", id)
      .order("start_time", { ascending: false })
      .limit(500),
    supabase
      .from("reviews")
      .select("id, rating, comment, created_at, services(id, name)")
      .eq("client_id", id)
      .order("created_at", { ascending: false }),
    supabase
      .from("intake_forms")
      .select(`
        id, hair_type, hair_density, hair_texture, concerns, goals,
        current_products, health_conditions, allergies,
        last_chemical_service, signed_at, created_at,
        appointments(start_time, services(name))
      `)
      .eq("client_id", id)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  if (clientResult.error || !clientResult.data) {
    return { client: null, appointments: [], reviews: [], intakeForm: null, error: "Client not found." };
  }

  return {
    client: clientResult.data as unknown as {
      id: string;
      full_name: string;
      email: string;
      phone: string | null;
      preferred_channel: string;
      admin_notes: string | null;
      stripe_customer_id: string | null;
      created_at: string;
      updated_at: string;
      staff: { id: string; name: string } | null;
    },
    appointments: (apptResult.data ?? []) as unknown as Array<{
      id: string;
      status: string;
      start_time: string;
      payment_status: string;
      booking_source: string | null;
      price_cents: number | null;
      services: { id: string; name: string; price_cents: number } | null;
      staff: { id: string; name: string } | null;
    }>,
    reviews: (reviewResult.data ?? []) as unknown as Array<{
      id: string;
      rating: number;
      comment: string | null;
      created_at: string;
      services: { id: string; name: string } | null;
    }>,
    intakeForm: intakeResult.data as unknown as {
      id: string;
      hair_type: string | null;
      hair_density: string | null;
      hair_texture: string | null;
      concerns: string | null;
      goals: string | null;
      current_products: string | null;
      health_conditions: string | null;
      allergies: string | null;
      last_chemical_service: string | null;
      signed_at: string | null;
      created_at: string;
      appointments: { start_time: string; services: { name: string } | null } | null;
    } | null,
    error: null,
  };
}

export async function updateClientAdminNotes(id: string, notes: string) {
  await requireAdmin();
  const supabase = supabaseAdmin();
  const { error } = await supabase
    .from("clients")
    .update({ admin_notes: notes, updated_at: new Date().toISOString() })
    .eq("id", id);

  if (error) return { error: "Failed to save notes." };
  revalidatePath(`/admin/clients/${id}`);
  return { success: true };
}

// ─── Feature 14: No-Show Protection ──────────────────────────────────────────

export async function chargeNoShow(appointmentId: string) {
  await requireAdmin();
  const supabase = supabaseAdmin();

  // 1. Fetch appointment + client + settings
  const [apptResult, settingsResult] = await Promise.all([
    supabase
      .from("appointments")
      .select("id, status, client_id, clients(id, full_name, stripe_customer_id)")
      .eq("id", appointmentId)
      .single(),
    supabase
      .from("settings")
      .select("no_show_fee_cents")
      .limit(1)
      .single(),
  ]);

  if (apptResult.error || !apptResult.data) {
    return { error: "Appointment not found." };
  }

  const appt = apptResult.data as unknown as {
    id: string;
    status: string;
    client_id: string;
    clients: { id: string; full_name: string; stripe_customer_id: string | null } | null;
  };

  if (appt.status === "no_show") {
    return { error: "Already marked as no-show." };
  }

  // 2. Mark as no_show immediately
  await supabase
    .from("appointments")
    .update({ status: "no_show", updated_at: new Date().toISOString() })
    .eq("id", appointmentId);

  const noShowFeeCents =
    (settingsResult.data as { no_show_fee_cents: number } | null)?.no_show_fee_cents ?? 0;
  const stripeCustomerId = appt.clients?.stripe_customer_id;

  // 3. Attempt Stripe charge if configured
  let charged = false;
  let chargeError: string | null = null;

  if (
    noShowFeeCents > 0 &&
    stripeCustomerId &&
    process.env.STRIPE_SECRET_KEY
  ) {
    try {
      const paymentMethods = await stripe.paymentMethods.list({
        customer: stripeCustomerId,
        type: "card",
      });

      const pm = paymentMethods.data[0];
      if (pm) {
        await stripe.paymentIntents.create({
          amount: noShowFeeCents,
          currency: "usd",
          customer: stripeCustomerId,
          payment_method: pm.id,
          off_session: true,
          confirm: true,
          description: `No-show fee — appointment ${appointmentId}`,
        });
        charged = true;
      } else {
        chargeError = "No saved payment method on file.";
      }
    } catch (err) {
      console.error("[chargeNoShow] Stripe charge failed:", err);
      chargeError = err instanceof Error ? err.message : "Card charge failed.";
    }
  }

  revalidatePath("/admin/dashboard");
  revalidatePath("/admin/bookings");
  revalidatePath("/admin/calendar");
  return { success: true, charged, chargeError };
}
