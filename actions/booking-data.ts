"use server";

import { supabaseAdmin } from "@/lib/supabase";
import { computeOpenSlots, type Slot } from "@/lib/availability";
import type { Service, Staff } from "@/types";

/**
 * Services shown on the public booking flow: not archived (`is_active`), enabled
 * for online booking (`online_booking_enabled`), and not an attach-only add-on.
 */
export async function getActiveServices(): Promise<Service[]> {
  const supabase = supabaseAdmin();
  const { data } = await supabase
    .from("services")
    .select("*")
    .eq("is_active", true)
    .eq("online_booking_enabled", true)
    .eq("is_addon", false)
    .order("sort_order", { nullsFirst: false })
    .order("name");
  return (data ?? []) as unknown as Service[];
}

/** Add-on services offered alongside a given main service, in menu order. */
export async function getServiceAddons(serviceId: string): Promise<Service[]> {
  const supabase = supabaseAdmin();
  const { data } = await supabase
    .from("service_addons")
    .select("addon:addon_service_id(*)")
    .eq("service_id", serviceId);
  return ((data ?? []) as unknown as Array<{ addon: Service | null }>)
    .map((r) => r.addon)
    .filter((s): s is Service => Boolean(s && (s as unknown as { is_active: boolean }).is_active))
    .sort((a, b) => (a.sort_order ?? Infinity) - (b.sort_order ?? Infinity));
}

/** Active staff who can perform a given service. */
export async function getStaffForService(serviceId: string): Promise<Staff[]> {
  const supabase = supabaseAdmin();
  const { data } = await supabase
    .from("staff_services")
    .select("staff:staff_id(id, name, role, bio, avatar_url, is_active)")
    .eq("service_id", serviceId);

  return ((data ?? []) as unknown as Array<{ staff: Staff | null }>)
    .map((row) => row.staff)
    .filter((s): s is Staff => Boolean(s && s.is_active));
}

export type BookingSettings = {
  open_time: string;
  close_time: string;
  slot_interval_minutes: number;
};

/** Salon hours + slot interval for slot generation. */
export async function getBookingSettings(): Promise<BookingSettings> {
  const supabase = supabaseAdmin();
  const { data } = await supabase
    .from("settings")
    .select("open_time, close_time, slot_interval_minutes")
    .limit(1)
    .maybeSingle();

  return (
    (data as BookingSettings | null) ?? {
      open_time: "09:00",
      close_time: "18:00",
      slot_interval_minutes: 30,
    }
  );
}

/**
 * Bookable slots for a service on a given date, for a specific stylist or "any".
 * Delegates to the shared `computeOpenSlots()` engine so `/book` and the admin
 * can never disagree about availability. Slots are `{ start, end }` ISO strings,
 * already filtered for stylist qualification, true time-range overlap, salon
 * hours, and past times.
 */
export async function getOpenSlots(
  date: string,
  staffIdChoice: string,
  serviceId: string,
  addonServiceIds: string[] = []
): Promise<Slot[]> {
  const addons = addonServiceIds.length ? await getServiceAddons(serviceId) : [];
  const extraMinutes = addons
    .filter((a) => addonServiceIds.includes(a.id))
    .reduce((sum, a) => sum + a.duration_minutes, 0);
  return computeOpenSlots({ date, staffIdChoice, serviceId, extraMinutes });
}
