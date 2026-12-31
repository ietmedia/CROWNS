import type { CalendarAppointment, BlockedTimeRow } from "@/actions/admin";
import { salonMinutes, parseHM } from "@/lib/salon-time";
import { sourceIcon } from "@/lib/booking-source";

export type { CalendarAppointment, BlockedTimeRow };
export { sourceIcon };

export type CalView = "month" | "week" | "day" | "agenda";

export type CalSettings = {
  open_time: string;
  close_time: string;
  slot_interval_minutes: number;
};

export const salonRangeOf = (s: CalSettings): [number, number] => [
  parseHM(s.open_time),
  parseHM(s.close_time),
];

/** Pixels per interval row in the week/day time grids. */
export const ROW_PX = 48;

/** Row start/end minutes and the list of row offsets for a time grid. */
export function gridRows(settings: CalSettings) {
  const startMin = parseHM(settings.open_time);
  const endMin = Math.max(parseHM(settings.close_time), startMin + 60);
  const step = settings.slot_interval_minutes || 30;
  const rows: number[] = [];
  for (let m = startMin; m < endMin; m += step) rows.push(m);
  return { startMin, endMin, step, rows };
}

/** Absolute top/height (px) for any [start,end) span within a time grid. */
export function spanGeometry(
  startISO: string,
  endISO: string,
  startMin: number,
  step: number
) {
  const s = salonMinutes(startISO);
  const durMin = Math.max(
    (new Date(endISO).getTime() - new Date(startISO).getTime()) / 60000,
    step
  );
  const top = ((s - startMin) / step) * ROW_PX;
  const height = Math.max((durMin / step) * ROW_PX - 2, 20);
  return { top, height };
}

export const blockGeometry = (
  a: CalendarAppointment,
  startMin: number,
  step: number
) => spanGeometry(a.start_time, a.end_time, startMin, step);

/** Minute-of-day segments to grey out (complement of workRanges in [startMin,endMin]).
 *  `undefined` → no shading; `[]` → the whole column. */
export function shadedSegments(
  workRanges: [number, number][] | undefined,
  startMin: number,
  endMin: number
): [number, number][] {
  if (!workRanges) return [];
  if (workRanges.length === 0) return [[startMin, endMin]];
  const sorted = [...workRanges].sort((a, b) => a[0] - b[0]);
  const out: [number, number][] = [];
  let cursor = startMin;
  for (const [a, b] of sorted) {
    if (a > cursor) out.push([cursor, Math.min(a, endMin)]);
    cursor = Math.max(cursor, b);
  }
  if (cursor < endMin) out.push([cursor, endMin]);
  return out.filter(([a, b]) => b > a);
}

export function timeLabel(iso: string) {
  return new Date(iso).toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone: "America/New_York",
  });
}

export function apptClientName(a: CalendarAppointment): string {
  return a.clients?.full_name ?? a.guest_name ?? "Walk-in";
}

/** The little icons shown on a calendar block. */
export function MarkerRow({ a }: { a: CalendarAppointment }) {
  const hasNote = Boolean(a.admin_notes || a.intake_notes);
  const prepaid = a.payment_status && a.payment_status !== "none";
  const form = a.intake_forms?.[0];
  const formPending = form ? !form.signed_at : false;

  return (
    <span className="inline-flex items-center gap-0.5 text-[10px] leading-none">
      <span title={`Booked: ${a.booking_source ?? "online"}`}>
        {sourceIcon(a.booking_source)}
      </span>
      {hasNote && <span title="Has a note">📝</span>}
      {prepaid && <span title="Payment on file">💲</span>}
      {formPending && <span title="Intake form not signed">📋</span>}
    </span>
  );
}
