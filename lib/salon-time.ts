// Salon-local time helpers. Appointment timestamps are stored as `timestamptz`
// (UTC) but every admin/customer-facing view reasons in the salon's wall-clock
// time. These convert an instant to salon-local parts without pulling in a date
// library. Keep the tz in one place.

export const SALON_TZ = "America/New_York";

const ymdFmt = new Intl.DateTimeFormat("en-CA", {
  timeZone: SALON_TZ,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const hmFmt = new Intl.DateTimeFormat("en-GB", {
  timeZone: SALON_TZ,
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

/** "YYYY-MM-DD" for an instant, in salon-local time. */
export function salonYMD(d: Date | string): string {
  return ymdFmt.format(typeof d === "string" ? new Date(d) : d);
}

/** Minutes elapsed since salon-local midnight for an instant (0–1439). */
export function salonMinutes(d: Date | string): number {
  const [h, m] = hmFmt
    .format(typeof d === "string" ? new Date(d) : d)
    .split(":")
    .map(Number);
  return h * 60 + m;
}

/** "HH:MM" (or "H:MM") → minutes since midnight. */
export function parseHM(s: string): number {
  const [h, m] = s.split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
}

/** minutes since midnight → "9:00 am" style label. */
export function fmtMinutes(mins: number): string {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  const ampm = h >= 12 ? "pm" : "am";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return m === 0 ? `${h12}${ampm}` : `${h12}:${String(m).padStart(2, "0")}${ampm}`;
}

/**
 * The salon-local instant for a given "YYYY-MM-DD" + minutes-since-midnight,
 * returned as an ISO string. Uses a fixed-offset probe so DST is handled: we
 * ask what UTC time renders as the desired wall time in SALON_TZ.
 */
export function salonInstant(ymd: string, minutes: number): string {
  const [y, mo, d] = ymd.split("-").map(Number);
  const h = Math.floor(minutes / 60);
  const mi = minutes % 60;
  // Start from the naive UTC guess, then correct by the tz offset at that time.
  const guess = new Date(Date.UTC(y, mo - 1, d, h, mi, 0));
  const asSalon = new Date(guess.toLocaleString("en-US", { timeZone: SALON_TZ }));
  const asUTC = new Date(guess.toLocaleString("en-US", { timeZone: "UTC" }));
  const offsetMs = asUTC.getTime() - asSalon.getTime();
  return new Date(guess.getTime() + offsetMs).toISOString();
}

/** Today in salon-local time, as "YYYY-MM-DD". */
export function salonToday(): string {
  return salonYMD(new Date());
}

/** Add `n` days to a "YYYY-MM-DD" string (calendar arithmetic, no tz drift). */
export function addDays(ymd: string, n: number): string {
  const [y, mo, d] = ymd.split("-").map(Number);
  const dt = new Date(Date.UTC(y, mo - 1, d));
  dt.setUTCDate(dt.getUTCDate() + n);
  return dt.toISOString().slice(0, 10);
}

/** The Monday on/before a given "YYYY-MM-DD". */
export function mondayOf(ymd: string): string {
  const [y, mo, d] = ymd.split("-").map(Number);
  const dt = new Date(Date.UTC(y, mo - 1, d));
  const dow = dt.getUTCDay(); // 0 Sun … 6 Sat
  const diff = dow === 0 ? -6 : 1 - dow;
  return addDays(ymd, diff);
}

/** JS weekday (0 = Sunday … 6 = Saturday) for a "YYYY-MM-DD". */
export function weekdayOf(ymd: string): number {
  const [y, mo, d] = ymd.split("-").map(Number);
  return new Date(Date.UTC(y, mo - 1, d)).getUTCDay();
}
