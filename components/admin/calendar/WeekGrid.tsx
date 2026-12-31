"use client";

import { salonYMD, salonToday, mondayOf, addDays, weekdayOf } from "@/lib/salon-time";
import { workRangesFor, type WeeklyHours } from "@/lib/schedule";
import TimeGrid, { type GridColumn } from "./TimeGrid";
import {
  salonRangeOf,
  type CalSettings,
  type CalendarAppointment,
  type BlockedTimeRow,
} from "./shared";

const DOW = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

type StaffLite = { id: string; name: string; working_hours: WeeklyHours };

export default function WeekGrid({
  anchor,
  appointments,
  blocks,
  staff,
  settings,
  onSlotClick,
  onApptClick,
  onBlockClick,
}: {
  anchor: string;
  appointments: CalendarAppointment[];
  blocks: BlockedTimeRow[];
  staff: StaffLite[];
  settings: CalSettings;
  onSlotClick: (col: GridColumn, minutes: number) => void;
  onApptClick: (a: CalendarAppointment) => void;
  onBlockClick: (b: BlockedTimeRow) => void;
}) {
  const weekStart = mondayOf(anchor);
  const today = salonToday();
  const salonRange = salonRangeOf(settings);

  const apptByDay = new Map<string, CalendarAppointment[]>();
  for (const a of appointments) {
    const key = salonYMD(a.start_time);
    (apptByDay.get(key) ?? apptByDay.set(key, []).get(key)!).push(a);
  }
  const blockByDay = new Map<string, BlockedTimeRow[]>();
  for (const b of blocks) {
    const key = salonYMD(b.start_time);
    (blockByDay.get(key) ?? blockByDay.set(key, []).get(key)!).push(b);
  }

  const columns: GridColumn[] = Array.from({ length: 7 }, (_, i) => {
    const ymd = addDays(weekStart, i);
    const wd = weekdayOf(ymd);
    // The week view is stylist-merged: white is any time at least one stylist works.
    const workRanges = staff.flatMap((s) =>
      workRangesFor(s.working_hours, wd, salonRange)
    );
    return {
      key: ymd,
      label: `${DOW[i]} ${Number(ymd.slice(-2))}`,
      highlight: ymd === today,
      ymd,
      appts: apptByDay.get(ymd) ?? [],
      blocks: blockByDay.get(ymd) ?? [],
      workRanges,
    };
  });

  return (
    <TimeGrid
      columns={columns}
      settings={settings}
      onSlotClick={onSlotClick}
      onApptClick={onApptClick}
      onBlockClick={onBlockClick}
    />
  );
}
