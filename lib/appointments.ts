// Single source of truth for appointment status: the vocabulary, display
// labels, colours (matched to Vagaro's legend), the legal state machine, and
// the predicates the rest of the app branches on. Nothing else should hardcode
// a status string list.

export const APPOINTMENT_STATUSES = [
  "requested",
  "accepted",
  "awaiting_confirmation",
  "confirmed",
  "checked_in",
  "in_progress",
  "completed",
  "no_show",
  "cancelled",
] as const;

export type AppointmentStatus = (typeof APPOINTMENT_STATUSES)[number];

export const STATUS_LABEL: Record<AppointmentStatus, string> = {
  requested: "Requested",
  accepted: "Accepted",
  awaiting_confirmation: "Awaiting Confirmation",
  confirmed: "Confirmed",
  checked_in: "Checked In",
  in_progress: "In Progress",
  completed: "Complete",
  no_show: "No Show",
  cancelled: "Cancelled",
};

/**
 * Per-status colour set:
 *  - `dot`  : hex, for inline styles (legend swatches, calendar left bar)
 *  - `chip` : Tailwind classes for a small badge
 *  - `bar`  : Tailwind classes for a calendar block (left border + tint)
 * Hues follow Vagaro's "Appointment Status Colors & Legend".
 */
export const STATUS_COLOR: Record<
  AppointmentStatus,
  { dot: string; chip: string; bar: string }
> = {
  requested: {
    dot: "#C9B8E4",
    chip: "bg-purple-400/15 text-purple-200 border-purple-400/30",
    bar: "border-l-purple-300 bg-purple-300/10",
  },
  accepted: {
    dot: "#7FB3E8",
    chip: "bg-sky-400/15 text-sky-200 border-sky-400/30",
    bar: "border-l-sky-300 bg-sky-300/10",
  },
  awaiting_confirmation: {
    dot: "#F5E1A4",
    chip: "bg-amber-300/15 text-amber-200 border-amber-300/30",
    bar: "border-l-amber-200 bg-amber-200/10",
  },
  confirmed: {
    dot: "#E8A0A0",
    chip: "bg-rose-400/15 text-rose-200 border-rose-400/30",
    bar: "border-l-rose-300 bg-rose-300/10",
  },
  checked_in: {
    dot: "#A8E0B0",
    chip: "bg-green-400/15 text-green-200 border-green-400/30",
    bar: "border-l-green-300 bg-green-300/10",
  },
  in_progress: {
    dot: "#3D8B5F",
    chip: "bg-emerald-600/20 text-emerald-200 border-emerald-600/40",
    bar: "border-l-emerald-600 bg-emerald-600/10",
  },
  completed: {
    dot: "#B8B8B8",
    chip: "bg-white/10 text-white/60 border-white/15",
    bar: "border-l-white/40 bg-white/5",
  },
  no_show: {
    dot: "#D64545",
    chip: "bg-red-500/20 text-red-300 border-red-500/30",
    bar: "border-l-red-500 bg-red-500/10",
  },
  cancelled: {
    dot: "#8A8A8A",
    chip: "bg-white/5 text-white/35 border-white/10 line-through",
    bar: "border-l-white/20 bg-white/[0.03]",
  },
};

/**
 * Legal next states for the inline status updater. `no_show` is intentionally
 * absent here — that transition runs through `chargeNoShow()` so it can attempt
 * the card charge — but the components add it back as a dedicated button.
 */
export const STATUS_TRANSITIONS: Record<AppointmentStatus, AppointmentStatus[]> = {
  requested: ["accepted", "awaiting_confirmation", "confirmed", "cancelled"],
  accepted: ["awaiting_confirmation", "confirmed", "cancelled"],
  awaiting_confirmation: ["confirmed", "cancelled"],
  confirmed: ["checked_in", "no_show", "cancelled"],
  checked_in: ["in_progress", "no_show"],
  in_progress: ["completed"],
  completed: [],
  no_show: [],
  cancelled: [],
};

export const DEFAULT_STATUS: AppointmentStatus = "requested";

export function isAppointmentStatus(s: string): s is AppointmentStatus {
  return (APPOINTMENT_STATUSES as readonly string[]).includes(s);
}

export function statusLabel(s: string): string {
  return isAppointmentStatus(s) ? STATUS_LABEL[s] : s;
}

/** Occupies the stylist's time — excluded slots on the booking grid. */
export function blocksSlot(s: string): boolean {
  return s !== "cancelled" && s !== "no_show";
}

/** Contributes to revenue / payroll totals. */
export function countsAsRevenue(s: string): boolean {
  return (
    s === "confirmed" ||
    s === "checked_in" ||
    s === "in_progress" ||
    s === "completed"
  );
}

/** No further workflow transitions. */
export function isTerminal(s: string): boolean {
  return s === "completed" || s === "no_show" || s === "cancelled";
}

/** Shows in a client's "upcoming" list and can still be cancelled by them. */
export function isUpcomingClientFacing(s: string): boolean {
  return (
    s === "requested" ||
    s === "accepted" ||
    s === "awaiting_confirmation" ||
    s === "confirmed"
  );
}

/** Statuses the generic `updateAppointmentStatus` action will accept. */
export const UPDATABLE_STATUSES: AppointmentStatus[] = APPOINTMENT_STATUSES.filter(
  (s) => s !== "no_show"
);

/** What this visit cost: the price saved on it, or today's price for the service. */
export function appointmentPrice(a: {
  price_cents?: number | null;
  services?: { price_cents: number } | null;
}): number {
  return a.price_cents ?? a.services?.price_cents ?? 0;
}
