"use client";

import { STATUS_COLOR, isAppointmentStatus } from "@/lib/appointments";
import { salonYMD, salonToday, mondayOf, addDays, weekdayOf } from "@/lib/salon-time";
import { apptClientName, timeLabel, type BlockedTimeRow, type CalendarAppointment } from "./shared";

const DOW = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export default function MonthGrid({
  anchor,
  appointments,
  blocks,
  closedWeekdays,
  onDayClick,
  onApptClick,
  onBlockClick,
}: {
  anchor: string; // YYYY-MM-DD within the month
  appointments: CalendarAppointment[];
  blocks: BlockedTimeRow[];
  /** 0 = Sunday … 6 = Saturday */
  closedWeekdays: number[];
  onDayClick: (ymd: string) => void;
  onApptClick: (a: CalendarAppointment) => void;
  onBlockClick: (b: BlockedTimeRow) => void;
}) {
  const month = anchor.slice(0, 7);
  const gridStart = mondayOf(`${month}-01`);
  const blocksByDay = new Map<string, BlockedTimeRow[]>();
  for (const b of blocks) {
    const key = salonYMD(b.start_time);
    blocksByDay.set(key, [...(blocksByDay.get(key) ?? []), b]);
  }

  const days = Array.from({ length: 42 }, (_, i) => addDays(gridStart, i));
  const today = salonToday();

  const byDay = new Map<string, CalendarAppointment[]>();
  for (const a of appointments) {
    const key = salonYMD(a.start_time);
    const arr = byDay.get(key) ?? [];
    arr.push(a);
    byDay.set(key, arr);
  }

  return (
    <div className="border-t border-border overflow-hidden">
      <div className="grid grid-cols-7 border-b border-border">
        {DOW.map((d) => (
          <div
            key={d}
            className="py-2 text-center text-text-primary text-sm font-medium"
          >
            {d}
          </div>
        ))}
      </div>
      <div className="grid grid-cols-7">
        {days.map((ymd) => {
          const list = (byDay.get(ymd) ?? []).sort((a, b) =>
            a.start_time.localeCompare(b.start_time)
          );
          return (
            <div
              key={ymd}
              className={`min-h-[112px] border-b border-r border-border p-1.5 last:border-r-0 ${closedWeekdays.includes(weekdayOf(ymd)) ? "bg-[#CFCFCF]" : ""}`}
            >
              <div className="flex items-center gap-1 mb-1">
              <button
                onClick={() => onDayClick(ymd)}
                className={`text-sm w-6 h-6 rounded-full flex items-center justify-center transition-colors ${
                  ymd === today
                    ? "bg-accent text-accent-foreground font-semibold"
                    : "text-text-primary hover:bg-surface-elevated"
                }`}
              >
                {Number(ymd.slice(-2))}
              </button>
              {ymd.endsWith("-01") && (
                <span className="text-xs text-text-secondary">
                  {new Date(`${ymd}T12:00:00`).toLocaleDateString("en-US", { month: "short" })}
                </span>
              )}
              </div>
              <div className="space-y-0.5">
                {(blocksByDay.get(ymd) ?? []).slice(0, 2).map((b) => (
                  <button
                    key={b.id}
                    onClick={() => onBlockClick(b)}
                    className="w-full rounded px-1.5 py-1 text-left text-[11px] font-semibold text-text-primary truncate bg-[#DDBD99] hover:bg-[#D3AF87]"
                  >
                    {b.reason || "Personal Task"}
                  </button>
                ))}
                {list.slice(0, 3).map((a) => {
                  const c = isAppointmentStatus(a.status)
                    ? STATUS_COLOR[a.status].dot
                    : "#8A8A8A";
                  return (
                    <button
                      key={a.id}
                      onClick={() => onApptClick(a)}
                      className="w-full rounded border-l-[5px] px-1.5 py-1 text-left text-[11px] font-semibold text-text-primary truncate"
                      style={{
                        borderLeftColor: c,
                        background: `color-mix(in srgb, ${c} 38%, white)`,
                      }}
                      title={`${timeLabel(a.start_time)} · ${apptClientName(a)} · ${a.services?.name ?? ""}`}
                    >
                      <span className="hidden sm:inline font-normal">{timeLabel(a.start_time)} </span>
                      {apptClientName(a)}
                    </button>
                  );
                })}
                {list.length > 3 && (
                  <button
                    onClick={() => onDayClick(ymd)}
                    className="text-[11px] text-gold hover:opacity-80"
                  >
                    +{list.length - 3} more
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
