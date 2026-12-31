import {
  getCalendarAppointments,
  getActiveStaff,
  getBlockedTime,
} from "@/actions/admin";
import { getBookingSettings } from "@/actions/booking-data";
import CalendarView from "@/components/admin/calendar/CalendarView";
import type { CalView } from "@/components/admin/calendar/shared";
import { salonToday, mondayOf, addDays, salonInstant } from "@/lib/salon-time";

export default async function AdminCalendarPage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string; date?: string; staff?: string }>;
}) {
  const sp = await searchParams;
  const view: CalView = ["month", "week", "day", "agenda"].includes(sp.view ?? "")
    ? (sp.view as CalView)
    : "week";
  const anchor = /^\d{4}-\d{2}-\d{2}$/.test(sp.date ?? "")
    ? (sp.date as string)
    : salonToday();
  const staffFilter = sp.staff || null;

  // Salon-local date range for the current view.
  let rangeStart: string;
  let rangeEnd: string;
  if (view === "month") {
    const firstOfMonth = `${anchor.slice(0, 7)}-01`;
    rangeStart = mondayOf(firstOfMonth);
    rangeEnd = addDays(rangeStart, 42); // 6-week grid
  } else if (view === "agenda") {
    rangeStart = `${anchor.slice(0, 7)}-01`;
    rangeEnd = `${addDays(rangeStart, 32).slice(0, 7)}-01`;
  } else if (view === "week") {
    rangeStart = mondayOf(anchor);
    rangeEnd = addDays(rangeStart, 7);
  } else {
    rangeStart = anchor;
    rangeEnd = addDays(anchor, 1);
  }

  const rangeStartISO = salonInstant(rangeStart, 0);
  const rangeEndISO = salonInstant(rangeEnd, 0);

  const [{ data: appointments }, blocks, staff, settings] = await Promise.all([
    getCalendarAppointments(rangeStartISO, rangeEndISO, staffFilter ?? undefined),
    getBlockedTime(rangeStartISO, rangeEndISO, staffFilter ?? undefined),
    getActiveStaff(),
    getBookingSettings(),
  ]);

  return (
    <CalendarView
        view={view}
        anchor={anchor}
        staffFilter={staffFilter}
        appointments={appointments}
        blocks={blocks}
        staff={staff}
        settings={settings}
      />
  );
}
