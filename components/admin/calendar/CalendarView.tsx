"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { addDays, mondayOf, salonToday } from "@/lib/salon-time";
import { deleteBlockedTime } from "@/actions/admin";
import AdminCreateBookingModal from "@/components/admin/AdminCreateBookingModal";
import BlockTimeModal from "./BlockTimeModal";
import MonthGrid from "./MonthGrid";
import WeekGrid from "./WeekGrid";
import DayGrid from "./DayGrid";
import StatusLegend from "./StatusLegend";
import AppointmentDrawer from "./AppointmentDrawer";
import type { GridColumn } from "./TimeGrid";
import CalendarSidebar from "./CalendarSidebar";
import AgendaList from "./AgendaList";
import { workRangesFor, type WeeklyHours } from "@/lib/schedule";
import {
  salonRangeOf,
  type CalSettings,
  type CalView,
  type CalendarAppointment,
  type BlockedTimeRow,
} from "./shared";

type StaffLite = { id: string; name: string; avatar_url: string | null; working_hours: WeeklyHours };

function shiftAnchor(anchor: string, view: CalView, dir: -1 | 1): string {
  if (view === "month" || view === "agenda") {
    const [y, m] = anchor.split("-").map(Number);
    const d = new Date(Date.UTC(y, m - 1 + dir, 1));
    return d.toISOString().slice(0, 10);
  }
  return addDays(anchor, dir * (view === "week" ? 7 : 1));
}

function headingFor(anchor: string, view: CalView): string {
  const d = new Date(`${anchor}T12:00:00`);
  if (view === "month" || view === "agenda") {
    return d.toLocaleDateString("en-US", { month: "long", year: "numeric" });
  }
  if (view === "week") {
    const start = new Date(`${mondayOf(anchor)}T12:00:00`);
    const end = new Date(`${addDays(mondayOf(anchor), 6)}T12:00:00`);
    const opt: Intl.DateTimeFormatOptions = { month: "short", day: "numeric" };
    return `${start.toLocaleDateString("en-US", opt)} – ${end.toLocaleDateString("en-US", opt)}`;
  }
  return d.toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
  });
}

export default function CalendarView({
  view,
  anchor,
  staffFilter,
  appointments,
  blocks,
  staff,
  settings,
}: {
  view: CalView;
  anchor: string;
  staffFilter: string | null;
  appointments: CalendarAppointment[];
  blocks: BlockedTimeRow[];
  staff: StaffLite[];
  settings: CalSettings;
}) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [bookingModal, setBookingModal] = useState<{
    date: string;
    time: string;
  } | null>(null);
  const [blockModal, setBlockModal] = useState<{ date: string; time?: string } | null>(
    null
  );
  const [drawerAppt, setDrawerAppt] = useState<CalendarAppointment | null>(null);
  const [panelOpen, setPanelOpen] = useState(true);
  const [addOpen, setAddOpen] = useState(false);
  const [legendOpen, setLegendOpen] = useState(false);

  function onBlockClick(b: BlockedTimeRow) {
    if (!confirm(`Remove this personal task${b.reason ? ` (${b.reason})` : ""}?`)) return;
    startTransition(async () => {
      await deleteBlockedTime(b.id);
      router.refresh();
    });
  }

  function go(next: { view?: CalView; anchor?: string; staff?: string | null }) {
    const params = new URLSearchParams();
    params.set("view", next.view ?? view);
    params.set("date", next.anchor ?? anchor);
    const s = next.staff === undefined ? staffFilter : next.staff;
    if (s) params.set("staff", s);
    router.push(`/admin/calendar?${params.toString()}`);
  }

  function onSlotClick(col: GridColumn, minutes: number) {
    const hh = String(Math.floor(minutes / 60)).padStart(2, "0");
    const mm = String(minutes % 60).padStart(2, "0");
    setBookingModal({ date: col.ymd, time: `T${hh}:${mm}:00` });
  }

  const shownStaff = staffFilter
    ? staff.filter((s) => s.id === staffFilter)
    : staff;

  // Cancelled appointments keep their time slot; don't paint them as blocks.
  const visibleAppts = appointments.filter((a) => a.status !== "cancelled");
  const shownBlocks = staffFilter
    ? blocks.filter((b) => b.staff_id === staffFilter || b.staff_id === null)
    : blocks;

  const salonRange = salonRangeOf(settings);
  const closedWeekdays = [0, 1, 2, 3, 4, 5, 6].filter(
    (wd) =>
      shownStaff.length > 0 &&
      shownStaff.every((s) => workRangesFor(s.working_hours, wd, salonRange).length === 0)
  );

  return (
    <div>
      {bookingModal && (
        <AdminCreateBookingModal
          open
          onClose={() => {
            setBookingModal(null);
            router.refresh();
          }}
          prefillDate={bookingModal.date}
          prefillTime={bookingModal.time}
        />
      )}

      <BlockTimeModal
        key={blockModal ? `${blockModal.date}-${blockModal.time}` : "closed"}
        open={blockModal !== null}
        onClose={() => setBlockModal(null)}
        staff={staff}
        prefillDate={blockModal?.date}
        prefillTime={blockModal?.time}
      />

      <AppointmentDrawer
        appt={drawerAppt}
        staff={staff}
        onClose={() => setDrawerAppt(null)}
      />

      <div className="flex flex-col lg:flex-row -m-4 sm:-m-6 rounded-2xl overflow-hidden min-h-[calc(100vh-60px)]">
        {panelOpen && <CalendarSidebar
          anchor={anchor}
          view={view}
          staff={staff}
          staffFilter={staffFilter}
          salonRange={salonRange}
          onPickDate={(ymd) => go({ anchor: ymd })}
          onPickStaff={(id) => go({ staff: id })}
        />}

        <div className="flex-1 min-w-0">
          {/* Toolbar */}
          <div className="flex flex-wrap items-center gap-2 px-4 py-3">
            <button
              type="button"
              aria-label={panelOpen ? "Hide side panel" : "Show side panel"}
              aria-expanded={panelOpen}
              onClick={() => setPanelOpen((o) => !o)}
              className="w-9 h-9 rounded flex items-center justify-center text-text-primary hover:bg-surface-elevated"
            >
              <svg width="22" height="18" viewBox="0 0 22 18" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
                <rect x="1" y="1" width="20" height="16" rx="2" />
                <path d={panelOpen ? "M6 1v16M17 9h-7m3-3-3 3 3 3" : "M6 1v16M10 9h7m-3-3 3 3-3 3"} />
              </svg>
            </button>
            <button
              type="button"
              onClick={() => go({ anchor: salonToday() })}
              className="bg-accent text-accent-foreground hover:bg-gold-light px-4 h-9 rounded text-sm font-medium"
            >
              Today
            </button>
            <button
              type="button"
              aria-label="Back"
              onClick={() => go({ anchor: shiftAnchor(anchor, view, -1) })}
              className="w-9 h-9 rounded text-xl text-text-primary hover:bg-surface-elevated"
            >
              ‹
            </button>
            <button
              type="button"
              aria-label="Forward"
              onClick={() => go({ anchor: shiftAnchor(anchor, view, 1) })}
              className="w-9 h-9 rounded text-xl text-text-primary hover:bg-surface-elevated"
            >
              ›
            </button>
            <span className="text-text-primary text-sm sm:text-base">
              {headingFor(anchor, view)}
            </span>

            <div className="ml-auto flex items-center gap-2">
              <div className="relative">
                <button
                  type="button"
                  aria-expanded={legendOpen}
                  onClick={() => setLegendOpen((o) => !o)}
                  className="px-3 h-9 rounded text-sm text-text-primary hover:bg-surface-elevated"
                >
                  Colors
                </button>
                {legendOpen && (
                  <div className="absolute right-0 mt-1 z-30">
                    <StatusLegend />
                  </div>
                )}
              </div>
              <select
                aria-label="Calendar view"
                value={view}
                onChange={(e) => go({ view: e.target.value as CalView })}
                className="h-9 rounded px-2 text-sm text-text-primary bg-surface border border-border-light"
              >
                <option value="day">Day</option>
                <option value="week">Week</option>
                <option value="month">Month</option>
                <option value="agenda">Agenda</option>
              </select>
              <div className="relative">
                <button
                  type="button"
                  aria-expanded={addOpen}
                  onClick={() => setAddOpen((o) => !o)}
                  className="bg-accent text-accent-foreground hover:bg-gold-light px-4 h-9 rounded text-sm font-medium"
                >
                  Add ▾
                </button>
                {addOpen && (
                  <div className="absolute right-0 mt-1 z-30 w-44 bg-surface border border-border rounded-lg shadow-lg py-2">
                    <button
                      type="button"
                      onClick={() => {
                        setAddOpen(false);
                        setBookingModal({ date: anchor, time: "T10:00:00" });
                      }}
                      className="block w-full px-4 py-2 text-left text-sm text-text-primary hover:bg-surface-elevated"
                    >
                      Appointment
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAddOpen(false);
                        setBlockModal({ date: anchor });
                      }}
                      className="block w-full px-4 py-2 text-left text-sm text-text-primary hover:bg-surface-elevated"
                    >
                      Personal Task
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>

          {(view === "month" || view === "week") && (
            <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-1 border-t border-border py-2 text-sm text-text-primary">
              {shownStaff.map((s) => (
                <span key={s.id} className="flex items-center gap-2">
                  <span
                    className="w-9 h-9 rounded-full bg-surface-elevated bg-cover bg-center flex items-center justify-center text-xs font-semibold text-text-secondary"
                    style={s.avatar_url ? { backgroundImage: `url("${s.avatar_url}")` } : undefined}
                  >
                    {!s.avatar_url && s.name.split(/\s+/).map((w) => w[0]).slice(0, 2).join("")}
                  </span>
                  {s.name}
                </span>
              ))}
            </div>
          )}

      {/* grid */}
      {view === "month" && (
        <MonthGrid
          anchor={anchor}
          appointments={visibleAppts}
          blocks={shownBlocks}
          closedWeekdays={closedWeekdays}
          onDayClick={(ymd) => go({ view: "day", anchor: ymd })}
          onApptClick={setDrawerAppt}
          onBlockClick={onBlockClick}
        />
      )}
      {view === "week" && (
        <WeekGrid
          anchor={anchor}
          appointments={visibleAppts}
          blocks={shownBlocks}
          staff={shownStaff}
          settings={settings}
          onSlotClick={onSlotClick}
          onApptClick={setDrawerAppt}
          onBlockClick={onBlockClick}
        />
      )}
      {view === "day" && (
        <DayGrid
          anchor={anchor}
          appointments={visibleAppts}
          blocks={shownBlocks}
          staff={shownStaff}
          settings={settings}
          onSlotClick={onSlotClick}
          onApptClick={setDrawerAppt}
          onBlockClick={onBlockClick}
        />
      )}
      {view === "agenda" && (
        <AgendaList
          appointments={visibleAppts}
          blocks={shownBlocks}
          onApptClick={setDrawerAppt}
          onBlockClick={onBlockClick}
        />
      )}
        </div>
      </div>
    </div>
  );
}
