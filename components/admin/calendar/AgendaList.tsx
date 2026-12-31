"use client";

import { STATUS_COLOR, isAppointmentStatus, statusLabel } from "@/lib/appointments";
import { salonYMD } from "@/lib/salon-time";
import {
  apptClientName,
  timeLabel,
  type BlockedTimeRow,
  type CalendarAppointment,
} from "./shared";

type Entry =
  | { kind: "appt"; at: string; appt: CalendarAppointment }
  | { kind: "block"; at: string; block: BlockedTimeRow };

export default function AgendaList({
  appointments,
  blocks,
  onApptClick,
  onBlockClick,
}: {
  appointments: CalendarAppointment[];
  blocks: BlockedTimeRow[];
  onApptClick: (a: CalendarAppointment) => void;
  onBlockClick: (b: BlockedTimeRow) => void;
}) {
  const entries: Entry[] = [
    ...appointments.map((appt) => ({ kind: "appt" as const, at: appt.start_time, appt })),
    ...blocks.map((block) => ({ kind: "block" as const, at: block.start_time, block })),
  ].sort((a, b) => new Date(a.at).getTime() - new Date(b.at).getTime());

  const days = new Map<string, Entry[]>();
  for (const e of entries) {
    const key = salonYMD(e.at);
    days.set(key, [...(days.get(key) ?? []), e]);
  }

  if (entries.length === 0) {
    return (
      <p className="py-16 text-center text-sm text-text-muted">
        Nothing on the calendar for these dates.
      </p>
    );
  }

  return (
    <div className="divide-y divide-border border-t border-border">
      {[...days].map(([ymd, list]) => (
        <section key={ymd} className="flex flex-col sm:flex-row gap-2 sm:gap-6 px-4 py-4">
          <h2 className="w-40 shrink-0 text-sm font-semibold text-text-primary">
            {new Date(`${ymd}T12:00:00`).toLocaleDateString("en-US", {
              weekday: "short",
              month: "short",
              day: "numeric",
            })}
          </h2>
          <div className="flex-1 space-y-1">
            {list.map((e) =>
              e.kind === "appt" ? (
                <button
                  key={e.appt.id}
                  type="button"
                  onClick={() => onApptClick(e.appt)}
                  className="w-full flex items-center gap-3 text-left text-sm px-2 py-1.5 rounded hover:bg-surface-elevated"
                >
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{
                      background: isAppointmentStatus(e.appt.status)
                        ? STATUS_COLOR[e.appt.status].dot
                        : "#8A8A8A",
                    }}
                  />
                  <span className="w-20 shrink-0 text-text-secondary">{timeLabel(e.at)}</span>
                  <span className="font-medium text-text-primary">{apptClientName(e.appt)}</span>
                  <span className="text-text-secondary truncate">{e.appt.services?.name}</span>
                  <span className="ml-auto text-xs text-text-muted">
                    {statusLabel(e.appt.status)}
                  </span>
                </button>
              ) : (
                <button
                  key={e.block.id}
                  type="button"
                  onClick={() => onBlockClick(e.block)}
                  className="w-full flex items-center gap-3 text-left text-sm px-2 py-1.5 rounded hover:bg-surface-elevated"
                >
                  <span className="w-2.5 h-2.5 rounded-full shrink-0 bg-[#DDBD99]" />
                  <span className="w-20 shrink-0 text-text-secondary">{timeLabel(e.at)}</span>
                  <span className="text-text-primary">{e.block.reason || "Personal Task"}</span>
                </button>
              )
            )}
          </div>
        </section>
      ))}
    </div>
  );
}
