"use client";

import { useState } from "react";
import { addDays, fmtMinutes, mondayOf, salonToday, weekdayOf } from "@/lib/salon-time";
import { workRangesFor, type WeeklyHours } from "@/lib/schedule";
import type { CalView } from "./shared";

const DOW = ["S", "M", "T", "W", "TH", "F", "S"];

function shiftMonth(month: string, dir: -1 | 1): string {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1 + dir, 1)).toISOString().slice(0, 7);
}

/** The always-visible left panel: small month on top, who's calendar below. */
export default function CalendarSidebar({
  anchor,
  view,
  staff,
  staffFilter,
  salonRange,
  onPickDate,
  onPickStaff,
}: {
  anchor: string;
  view: CalView;
  staff: { id: string; name: string; working_hours: WeeklyHours }[];
  staffFilter: string | null;
  salonRange: [number, number];
  onPickDate: (ymd: string) => void;
  onPickStaff: (id: string | null) => void;
}) {
  // Browsing the small month doesn't move the main calendar until a day is picked,
  // but moving the main calendar brings the small month along.
  const [browsed, setBrowsed] = useState({ anchor, month: anchor.slice(0, 7) });
  const month = browsed.anchor === anchor ? browsed.month : anchor.slice(0, 7);
  const setMonth = (m: string) => setBrowsed({ anchor, month: m });

  const [showIn, setShowIn] = useState(false);
  const first = `${month}-01`;
  const start = addDays(first, -weekdayOf(first));
  const days = Array.from({ length: 42 }, (_, i) => addDays(start, i));
  const today = salonToday();
  const title = new Date(`${first}T12:00:00`).toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
  });
  const weekStart = mondayOf(anchor);
  const inView = (ymd: string) =>
    view === "week" && ymd >= weekStart && ymd <= addDays(weekStart, 6);

  return (
    <aside className="w-full lg:w-[222px] shrink-0 bg-background lg:border-r border-border p-4 flex flex-col">
      <h1 className="font-display text-text-primary mb-3">Calendar</h1>

      <div className="flex items-center justify-between mb-2">
        <span className="text-sm font-medium text-text-primary">{title}</span>
        <span className="flex">
          <button
            type="button"
            aria-label="Previous month"
            onClick={() => setMonth(shiftMonth(month, -1))}
            className="w-7 h-7 rounded hover:bg-surface-elevated text-text-primary"
          >
            ‹
          </button>
          <button
            type="button"
            aria-label="Next month"
            onClick={() => setMonth(shiftMonth(month, 1))}
            className="w-7 h-7 rounded hover:bg-surface-elevated text-text-primary"
          >
            ›
          </button>
        </span>
      </div>

      <div className="grid grid-cols-7 max-w-[260px] text-center text-xs">
        {DOW.map((d, i) => (
          <span key={i} className="py-1 font-medium text-text-secondary">
            {d}
          </span>
        ))}
        {days.map((ymd) => {
          const selected = ymd === anchor;
          return (
            <button
              key={ymd}
              type="button"
              onClick={() => onPickDate(ymd)}
              aria-label={ymd}
              aria-current={ymd === today ? "date" : undefined}
              className={`h-7 flex items-center justify-center ${
                inView(ymd) ? "bg-gold/10" : ""
              }`}
            >
              <span
                className={`w-6 h-6 rounded-full flex items-center justify-center ${
                  selected
                    ? "bg-accent text-accent-foreground font-semibold"
                    : ymd === today
                      ? "border border-accent text-gold font-semibold"
                      : ymd.slice(0, 7) === month
                        ? "text-text-primary hover:bg-surface-elevated"
                        : "text-text-muted opacity-70 hover:bg-surface-elevated"
                }`}
              >
                {Number(ymd.slice(-2))}
              </span>
            </button>
          );
        })}
      </div>

      <p className="mt-4 mb-2 border-b border-border">
        <span className="inline-block pb-2 -mb-px border-b-2 border-text-primary text-sm font-medium text-text-primary">
          Calendars
        </span>
      </p>
      <label className="flex items-center gap-2 py-1.5 text-sm text-text-primary cursor-pointer">
        <input
          type="checkbox"
          className="accent-[#2B2B2B] w-4 h-4"
          checked={!staffFilter}
          onChange={() => onPickStaff(null)}
        />
        Employees
      </label>
      {staff.map((s) => (
        <label
          key={s.id}
          className="flex items-center gap-2 py-1.5 pl-4 text-sm text-text-primary cursor-pointer"
        >
          <input
            type="checkbox"
            className="accent-[#2B2B2B] w-4 h-4"
            checked={!staffFilter || staffFilter === s.id}
            onChange={() => onPickStaff(staffFilter === s.id || staff.length === 1 ? null : s.id)}
          />
          {s.name}
        </label>
      ))}

      <div className="mt-4 lg:mt-auto pt-3 border-t border-border">
        {showIn && (
          <ul className="mb-2 space-y-1 text-sm text-text-primary">
            {staff.map((s) => {
              const ranges = workRangesFor(s.working_hours, weekdayOf(today), salonRange);
              return (
                <li key={s.id}>
                  {s.name}
                  <span className="block text-xs text-text-secondary">
                    {ranges.length
                      ? ranges.map(([a, b]) => `${fmtMinutes(a)} to ${fmtMinutes(b)}`).join(", ")
                      : "Off today"}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
        <button
          type="button"
          aria-expanded={showIn}
          onClick={() => setShowIn((o) => !o)}
          className="w-full flex items-center justify-between rounded bg-accent text-accent-foreground hover:bg-gold-light px-4 h-9 text-sm font-medium"
        >
          In Today <span aria-hidden="true">{showIn ? "▴" : "▸"}</span>
        </button>
      </div>
    </aside>
  );
}
