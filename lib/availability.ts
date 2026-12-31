// The one and only bookable-slot calculator. Both the public booking flow
// (`/book`) and the admin ("+ New booking", calendar slot click, reschedule)
// go through this so they can never disagree about what's open.
//
// A slot is offered only when, for the chosen stylist (or at least one qualified
// stylist for "any"):
//   - the slot is inside their working hours for that weekday
//   - no blocking appointment overlaps their footprint
//   - no blocked-time entry (theirs or salon-wide) overlaps
//   - the start is in the future
// Times are built in SALON_TZ, never the server's timezone.
import "server-only";
import { supabaseAdmin } from "@/lib/supabase";
import {
  salonInstant,
  salonMinutes,
  parseHM,
  weekdayOf,
  SALON_TZ,
} from "@/lib/salon-time";
import { workRangesFor, withinWorkRanges, type WeeklyHours } from "@/lib/schedule";
import { blocksSlot } from "@/lib/appointments";

export type Slot = { start: string; end: string };

const FALLBACK_SETTINGS = {
  open_time: "09:00",
  close_time: "18:00",
  slot_interval_minutes: 30,
};

type ServiceFootprint = {
  duration_minutes: number;
  buffer_before_minutes: number;
  buffer_after_minutes: number;
  processing_time_minutes: number;
  finishing_time_minutes: number;
};

const FOOTPRINT_COLUMNS =
  "duration_minutes, buffer_before_minutes, buffer_after_minutes, processing_time_minutes, finishing_time_minutes";

function fp(raw: Partial<ServiceFootprint> | null | undefined): ServiceFootprint {
  return {
    duration_minutes: raw?.duration_minutes ?? 60,
    buffer_before_minutes: raw?.buffer_before_minutes ?? 0,
    buffer_after_minutes: raw?.buffer_after_minutes ?? 0,
    processing_time_minutes: raw?.processing_time_minutes ?? 0,
    finishing_time_minutes: raw?.finishing_time_minutes ?? 0,
  };
}

type Interval = [number, number]; // [startMs, endMs)
type BusyAppt = { id: string; iv: Interval[] };

/** The busy sub-intervals a service occupies the stylist for. Processing gap omitted. */
function busyIntervals(startMs: number, s: ServiceFootprint): Interval[] {
  const MIN = 60_000;
  const endMs = startMs + s.duration_minutes * MIN;
  const out: Interval[] = [];
  if (s.buffer_before_minutes > 0) {
    out.push([startMs - s.buffer_before_minutes * MIN, startMs]);
  }
  if (s.processing_time_minutes > 0) {
    const activeBefore = Math.max(
      s.duration_minutes - s.processing_time_minutes - s.finishing_time_minutes,
      0
    );
    out.push([startMs, startMs + activeBefore * MIN]);
    if (s.finishing_time_minutes > 0) {
      out.push([endMs - s.finishing_time_minutes * MIN, endMs]);
    }
  } else {
    out.push([startMs, endMs]);
  }
  if (s.buffer_after_minutes > 0) {
    out.push([endMs, endMs + s.buffer_after_minutes * MIN]);
  }
  return out.filter(([a, b]) => b > a);
}

const overlapsAny = (a: Interval[], b: Interval[]) =>
  a.some(([s1, e1]) => b.some(([s2, e2]) => s1 < e2 && e1 > s2));

const rangeOverlaps = (s: number, e: number, list: Interval[]) =>
  list.some(([s2, e2]) => s < e2 && e > s2);

type StylistCtx = {
  id: string;
  workRanges: [number, number][]; // minute-of-day
  appts: BusyAppt[];
  blocks: Interval[]; // blocked-time entries for this stylist
};

type Ctx = {
  svc: ServiceFootprint;
  settings: typeof FALLBACK_SETTINGS;
  stylists: StylistCtx[]; // 1 for a specific stylist, N for "any"
  unassigned: BusyAppt[]; // null-staff ("any") bookings — consume capacity
  salonBlocks: Interval[]; // salon-wide blocked time — zeroes everyone
};

type VisitLength = {
  /** Minutes the chosen add-ons put on top of the service. */
  extraMinutes?: number;
  /** Replaces the service's usual length, for a visit that already exists. */
  durationMinutes?: number;
};

async function loadContext(
  date: string,
  serviceId: string,
  staffIdChoice: string,
  length: VisitLength = {}
): Promise<Ctx | null> {
  const supabase = supabaseAdmin();

  const [serviceRes, settingsRes] = await Promise.all([
    supabase.from("services").select(FOOTPRINT_COLUMNS).eq("id", serviceId).maybeSingle(),
    supabase
      .from("settings")
      .select("open_time, close_time, slot_interval_minutes")
      .limit(1)
      .maybeSingle(),
  ]);
  if (!serviceRes.data) return null;

  const svc = fp(serviceRes.data as Partial<ServiceFootprint>);
  svc.duration_minutes = (length.durationMinutes ?? svc.duration_minutes) + (length.extraMinutes ?? 0);
  const settings =
    (settingsRes.data as typeof FALLBACK_SETTINGS | null) ?? FALLBACK_SETTINGS;
  const weekday = weekdayOf(date);
  const salonRange: [number, number] = [
    parseHM(settings.open_time),
    parseHM(settings.close_time),
  ];

  // Stylists in play, with their weekly hours.
  let stylistRows: { id: string; working_hours: WeeklyHours | null }[] = [];
  if (staffIdChoice === "any") {
    const { data } = await supabase
      .from("staff_services")
      .select("staff:staff_id(id, is_active, working_hours)")
      .eq("service_id", serviceId);
    stylistRows = ((data ?? []) as unknown as Array<{
      staff:
        | { id: string; is_active: boolean; working_hours: WeeklyHours | null }
        | { id: string; is_active: boolean; working_hours: WeeklyHours | null }[]
        | null;
    }>)
      .map((r) => (Array.isArray(r.staff) ? r.staff[0] : r.staff))
      .filter((s): s is { id: string; is_active: boolean; working_hours: WeeklyHours | null } =>
        Boolean(s && s.is_active)
      )
      .map((s) => ({ id: s.id, working_hours: s.working_hours }));
    if (stylistRows.length === 0) return null;
  } else {
    const { data } = await supabase
      .from("staff")
      .select("id, working_hours")
      .eq("id", staffIdChoice)
      .maybeSingle();
    stylistRows = [
      {
        id: staffIdChoice,
        working_hours: (data as { working_hours: WeeklyHours | null } | null)?.working_hours ?? null,
      },
    ];
  }
  const relevantIds = stylistRows.map((s) => s.id);

  // ±1 day window (covers tz edges).
  const from = new Date(`${date}T00:00:00Z`);
  from.setUTCDate(from.getUTCDate() - 1);
  const to = new Date(`${date}T00:00:00Z`);
  to.setUTCDate(to.getUTCDate() + 2);

  // Blocking appointments.
  let apptQuery = supabase
    .from("appointments")
    .select(`id, staff_id, start_time, end_time, status, services(${FOOTPRINT_COLUMNS})`)
    .gte("start_time", from.toISOString())
    .lt("start_time", to.toISOString());
  if (staffIdChoice !== "any") apptQuery = apptQuery.eq("staff_id", staffIdChoice);
  const { data: apptData } = await apptQuery;

  const apptsByStylist = new Map<string, BusyAppt[]>();
  const unassigned: BusyAppt[] = [];
  for (const a of (apptData ?? []) as unknown as Array<{
    id: string;
    staff_id: string | null;
    start_time: string;
    end_time: string;
    status: string;
    services: Partial<ServiceFootprint> | Partial<ServiceFootprint>[] | null;
  }>) {
    if (!blocksSlot(a.status)) continue;
    const raw = Array.isArray(a.services) ? a.services[0] : a.services;
    const entry: BusyAppt = {
      id: a.id,
      // The visit's own length, not the service's usual one: add-ons, imported
      // visits and edited times can all make it longer or shorter.
      iv: busyIntervals(new Date(a.start_time).getTime(), {
        ...fp(raw),
        duration_minutes: (Date.parse(a.end_time) - Date.parse(a.start_time)) / 60_000,
      }),
    };
    if (a.staff_id === null) {
      if (staffIdChoice === "any") unassigned.push(entry);
    } else if (staffIdChoice === "any" && !relevantIds.includes(a.staff_id)) {
      // appointment for a stylist who can't perform this service — ignore
    } else {
      const list = apptsByStylist.get(a.staff_id) ?? [];
      list.push(entry);
      apptsByStylist.set(a.staff_id, list);
    }
  }

  // Blocked time (staff-specific + salon-wide).
  const { data: blockData } = await supabase
    .from("blocked_time")
    .select("staff_id, start_time, end_time")
    .lt("start_time", to.toISOString())
    .gt("end_time", from.toISOString());

  const blocksByStylist = new Map<string, Interval[]>();
  const salonBlocks: Interval[] = [];
  for (const b of (blockData ?? []) as Array<{
    staff_id: string | null;
    start_time: string;
    end_time: string;
  }>) {
    const iv: Interval = [
      new Date(b.start_time).getTime(),
      new Date(b.end_time).getTime(),
    ];
    if (b.staff_id === null) salonBlocks.push(iv);
    else if (relevantIds.includes(b.staff_id)) {
      const list = blocksByStylist.get(b.staff_id) ?? [];
      list.push(iv);
      blocksByStylist.set(b.staff_id, list);
    }
  }

  const stylists: StylistCtx[] = stylistRows.map((s) => ({
    id: s.id,
    workRanges: workRangesFor(s.working_hours, weekday, salonRange),
    appts: apptsByStylist.get(s.id) ?? [],
    blocks: blocksByStylist.get(s.id) ?? [],
  }));

  return { svc, settings, stylists, unassigned, salonBlocks };
}

/** Is this stylist free for a slot starting at `startMs`? */
function stylistFree(
  st: StylistCtx,
  mine: Interval[],
  startMs: number,
  durationMin: number,
  salonBlocks: Interval[],
  ignoreIds: Set<string>
): boolean {
  const startMin = salonMinutes(new Date(startMs));
  if (!withinWorkRanges(startMin, durationMin, st.workRanges)) return false;

  const bareStart = mine[0]?.[0] ?? startMs;
  const bareEnd = mine[mine.length - 1]?.[1] ?? startMs;

  for (const a of st.appts) {
    if (ignoreIds.has(a.id)) continue;
    if (overlapsAny(mine, a.iv)) return false;
  }
  if (rangeOverlaps(bareStart, bareEnd, st.blocks)) return false;
  if (rangeOverlaps(bareStart, bareEnd, salonBlocks)) return false;
  return true;
}

/** How many stylists are free for a slot at `startMs`. Specific → 0 or 1. */
function freeCapacity(
  ctx: Ctx,
  startMs: number,
  staffIdChoice: string,
  ignoreIds: Set<string>
): number {
  const mine = busyIntervals(startMs, ctx.svc);
  const freeCount = ctx.stylists.filter((st) =>
    stylistFree(st, mine, startMs, ctx.svc.duration_minutes, ctx.salonBlocks, ignoreIds)
  ).length;

  if (staffIdChoice !== "any") return freeCount; // 0 or 1

  const unassignedClashes = ctx.unassigned.filter(
    (u) => !ignoreIds.has(u.id) && overlapsAny(mine, u.iv)
  ).length;
  return freeCount - unassignedClashes;
}

type ComputeOpts = VisitLength & {
  date: string;
  staffIdChoice: string;
  serviceId: string;
  ignoreAppointmentId?: string;
};

export async function computeOpenSlots({
  date,
  staffIdChoice,
  serviceId,
  ignoreAppointmentId,
  extraMinutes,
}: ComputeOpts): Promise<Slot[]> {
  const ctx = await loadContext(date, serviceId, staffIdChoice, { extraMinutes });
  if (!ctx) return [];

  const openMin = parseHM(ctx.settings.open_time);
  const closeMin = parseHM(ctx.settings.close_time);
  const step = ctx.settings.slot_interval_minutes || 30;
  const now = Date.now();
  const ignoreIds = new Set(ignoreAppointmentId ? [ignoreAppointmentId] : []);
  const out: Slot[] = [];

  for (let m = openMin; m + ctx.svc.duration_minutes <= closeMin; m += step) {
    const start = salonInstant(date, m);
    const startMs = new Date(start).getTime();
    if (startMs <= now) continue;
    if (freeCapacity(ctx, startMs, staffIdChoice, ignoreIds) > 0) {
      out.push({
        start,
        end: new Date(startMs + ctx.svc.duration_minutes * 60_000).toISOString(),
      });
    }
  }
  return out;
}

/** Exact-range availability for writes (reschedule). Ignores the row being moved. */
export async function isRangeAvailable(opts: VisitLength & {
  start: string;
  staffIdChoice: string;
  serviceId: string;
  ignoreAppointmentId?: string;
}): Promise<boolean> {
  const date = new Date(opts.start).toLocaleDateString("en-CA", {
    timeZone: SALON_TZ,
  });
  const ctx = await loadContext(date, opts.serviceId, opts.staffIdChoice, opts);
  if (!ctx) return false;
  const ignoreIds = new Set(
    opts.ignoreAppointmentId ? [opts.ignoreAppointmentId] : []
  );
  return (
    freeCapacity(ctx, new Date(opts.start).getTime(), opts.staffIdChoice, ignoreIds) > 0
  );
}
