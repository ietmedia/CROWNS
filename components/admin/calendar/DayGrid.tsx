"use client";

import { weekdayOf } from "@/lib/salon-time";
import { workRangesFor, type WeeklyHours } from "@/lib/schedule";
import TimeGrid, { type GridColumn } from "./TimeGrid";
import {
  salonRangeOf,
  type CalSettings,
  type CalendarAppointment,
  type BlockedTimeRow,
} from "./shared";

type StaffLite = { id: string; name: string; working_hours: WeeklyHours };

export default function DayGrid({
  anchor,
  appointments,
  blocks,
  staff,
  settings,
  onSlotClick,
  onApptClick,
  onBlockClick,
}: {
  anchor: string; // YYYY-MM-DD
  appointments: CalendarAppointment[];
  blocks: BlockedTimeRow[];
  staff: StaffLite[];
  settings: CalSettings;
  onSlotClick: (col: GridColumn, minutes: number) => void;
  onApptClick: (a: CalendarAppointment) => void;
  onBlockClick: (b: BlockedTimeRow) => void;
}) {
  const wd = weekdayOf(anchor);
  const salonRange = salonRangeOf(settings);
  const salonBlocks = blocks.filter((b) => b.staff_id === null);
  const hasUnassigned = appointments.some((a) => !a.staff?.id);

  const columns: GridColumn[] = [];

  if (hasUnassigned) {
    columns.push({
      key: "__unassigned",
      label: "Unassigned",
      ymd: anchor,
      staffId: null,
      appts: appointments.filter((a) => !a.staff?.id),
      blocks: salonBlocks,
      workRanges: [salonRange],
    });
  }

  for (const s of staff) {
    columns.push({
      key: s.id,
      label: s.name,
      ymd: anchor,
      staffId: s.id,
      appts: appointments.filter((a) => a.staff?.id === s.id),
      blocks: blocks.filter((b) => b.staff_id === s.id || b.staff_id === null),
      workRanges: workRangesFor(s.working_hours, wd, salonRange),
    });
  }

  if (staff.length === 0 && !hasUnassigned) {
    columns.push({
      key: "__all",
      label: "All",
      ymd: anchor,
      appts: appointments,
      blocks: salonBlocks,
      workRanges: [salonRange],
    });
  }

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
