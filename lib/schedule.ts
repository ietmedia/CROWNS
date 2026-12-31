// Per-stylist weekly working hours. Stored on `staff.working_hours` as
// { "0".."6": [["HH:MM","HH:MM"], ...] } keyed by JS weekday (0 = Sunday).
//
// Semantics:
//  - working_hours == {} (never configured) → the stylist works the salon's
//    open→close every day. Keeps the pre-feature stylists working with no setup.
//  - working_hours has any keys → it is authoritative. A weekday with no key, or
//    an empty array, means the stylist is OFF that day.
import { parseHM } from "@/lib/salon-time";

export type WeeklyHours = Record<string, [string, string][]>;

/** Minute-of-day ranges a stylist works on `weekday`, given the salon fallback. */
export function workRangesFor(
  wh: WeeklyHours | null | undefined,
  weekday: number,
  salonRange: [number, number]
): [number, number][] {
  if (!wh || typeof wh !== "object" || Object.keys(wh).length === 0) {
    return [salonRange];
  }
  const ranges = wh[String(weekday)] ?? [];
  return ranges
    .map(([a, b]) => [parseHM(a), parseHM(b)] as [number, number])
    .filter(
      ([a, b]) => Number.isFinite(a) && Number.isFinite(b) && b > a
    );
}

/** True when [startMin, startMin+durationMin] fits entirely inside a work range. */
export function withinWorkRanges(
  startMin: number,
  durationMin: number,
  ranges: [number, number][]
): boolean {
  const endMin = startMin + durationMin;
  return ranges.some(([a, b]) => startMin >= a && endMin <= b);
}
