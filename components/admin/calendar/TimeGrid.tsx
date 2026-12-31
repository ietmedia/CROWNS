"use client";

import { STATUS_COLOR, isAppointmentStatus, statusLabel } from "@/lib/appointments";
import { useEffect, useRef } from "react";
import { fmtMinutes, salonMinutes, salonToday } from "@/lib/salon-time";
import {
  ROW_PX,
  gridRows,
  blockGeometry,
  spanGeometry,
  shadedSegments,
  apptClientName,
  timeLabel,
  MarkerRow,
  type CalSettings,
  type CalendarAppointment,
  type BlockedTimeRow,
} from "./shared";

export type GridColumn = {
  key: string;
  label: string;
  sublabel?: string;
  highlight?: boolean;
  ymd: string;
  staffId?: string | null;
  appts: CalendarAppointment[];
  blocks?: BlockedTimeRow[];
  /** Minute-of-day work ranges; undefined = no shading, [] = whole column off. */
  workRanges?: [number, number][];
};

export default function TimeGrid({
  columns,
  settings,
  onSlotClick,
  onApptClick,
  onBlockClick,
}: {
  columns: GridColumn[];
  settings: CalSettings;
  onSlotClick: (col: GridColumn, minutes: number) => void;
  onApptClick: (a: CalendarAppointment) => void;
  onBlockClick?: (b: BlockedTimeRow) => void;
}) {
  const { startMin, endMin, step, rows } = gridRows(settings);
  const gridH = rows.length * ROW_PX;
  const today = salonToday();

  // Red "now" line, moved every minute without re-rendering the grid.
  const bodyRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const place = () => {
      const now = salonMinutes(new Date().toISOString());
      bodyRef.current?.querySelectorAll<HTMLElement>("[data-now-line]").forEach((el) => {
        el.style.top = `${((now - startMin) / step) * ROW_PX}px`;
        el.hidden = now < startMin || now > endMin;
      });
    };
    place();
    const t = setInterval(place, 60_000);
    return () => clearInterval(t);
  }, [startMin, endMin, step, columns]);

  return (
    <div className="border-t border-border overflow-x-auto">
      {/* Column headers */}
      <div
        className="grid border-b border-border min-w-[640px]"
        style={{ gridTemplateColumns: `56px repeat(${columns.length}, minmax(0,1fr))` }}
      >
        <div className="border-r border-border" />
        {columns.map((c) => (
          <div
            key={c.key}
            className={`py-2 text-center border-r border-border last:border-r-0 ${
              c.highlight ? "bg-gold/[0.06]" : ""
            }`}
          >
            <p
              className={`text-sm font-medium ${
                c.highlight ? "text-gold" : "text-text-primary"
              }`}
            >
              {c.label}
            </p>
            {c.sublabel && (
              <p
                className={`text-sm font-medium mt-0.5 ${
                  c.highlight ? "text-gold" : "text-text-secondary"
                }`}
              >
                {c.sublabel}
              </p>
            )}
          </div>
        ))}
      </div>

      {/* Body */}
      <div
        ref={bodyRef}
        className="grid overflow-y-auto min-w-[640px]"
        style={{
          gridTemplateColumns: `56px repeat(${columns.length}, minmax(0,1fr))`,
          maxHeight: "max(420px, calc(100vh - 262px))",
        }}
      >
        {/* Time gutter */}
        <div className="border-r border-border relative" style={{ height: gridH }}>
          {rows.map((m, i) => (
            <div
              key={m}
              className={`absolute right-2 leading-none ${
                m % 60 === 0
                  ? "text-text-primary text-xs font-semibold"
                  : "text-text-muted text-[11px]"
              }`}
              style={{ top: i * ROW_PX + 5 }}
            >
              {m % 60 === 0 ? fmtMinutes(m).replace(/(am|pm)$/, (x) => ` ${x.toUpperCase()}`) : m % 60}
            </div>
          ))}
        </div>

        {/* Columns */}
        {columns.map((col) => (
          <div
            key={col.key}
            className={`relative border-r border-border last:border-r-0 ${
              col.highlight ? "bg-gold/[0.02]" : ""
            }`}
            style={{ height: gridH }}
          >
            {col.ymd === today && (
              <div
                data-now-line
                hidden
                className="absolute inset-x-0 h-0.5 bg-[#D32F2F] pointer-events-none"
                style={{ zIndex: 20 }}
              />
            )}

            {/* out-of-hours shading */}
            {shadedSegments(col.workRanges, startMin, endMin).map(([a, b], i) => (
              <div
                key={`shade-${i}`}
                className="absolute inset-x-0 bg-[#CFCFCF] pointer-events-none"
                style={{
                  top: ((a - startMin) / step) * ROW_PX,
                  height: ((b - a) / step) * ROW_PX,
                  zIndex: 1,
                }}
              />
            ))}

            {/* clickable slot rows */}
            {rows.map((m, i) => (
              <button
                key={m}
                onClick={() => onSlotClick(col, m)}
                className="absolute w-full border-t border-border hover:bg-gold/10 transition-colors group"
                style={{ top: i * ROW_PX, height: ROW_PX, zIndex: 2 }}
                title={`Book ${fmtMinutes(m)} · ${col.label}`}
              >
                <span className="absolute right-1 top-0.5 text-text-muted text-xs opacity-0 group-hover:opacity-100">
                  +
                </span>
              </button>
            ))}

            {/* blocked time */}
            {(col.blocks ?? []).map((b) => {
              const { top, height } = spanGeometry(
                b.start_time,
                b.end_time,
                startMin,
                step
              );
              return (
                <button
                  key={b.id}
                  onClick={() => onBlockClick?.(b)}
                  className="absolute left-0.5 right-0.5 rounded px-1.5 py-1 overflow-hidden text-left flex flex-col items-start bg-[#DDBD99] hover:bg-[#D3AF87]"
                  style={{ top, height, zIndex: 9 }}
                  title={`Personal Task${b.reason ? ` · ${b.reason}` : ""}`}
                >
                  <p className="text-text-primary text-xs font-semibold truncate leading-tight">
                    {b.reason || "Personal Task"}
                  </p>
                </button>
              );
            })}

            {/* appointment blocks */}
            {col.appts.map((a) => {
              const { top, height } = blockGeometry(a, startMin, step);
              const color = isAppointmentStatus(a.status)
                ? STATUS_COLOR[a.status].dot
                : "#B8B8B8";
              return (
                <button
                  key={a.id}
                  onClick={() => onApptClick(a)}
                  className="absolute left-0.5 right-0.5 rounded border-l-[6px] px-1.5 py-1 overflow-hidden text-left flex flex-col items-start"
                  style={{
                    top,
                    height,
                    zIndex: 10,
                    borderLeftColor: color,
                    background: `color-mix(in srgb, ${color} 38%, white)`,
                  }}
                  title={`${timeLabel(a.start_time)} · ${apptClientName(a)} · ${a.services?.name ?? ""} · ${statusLabel(a.status)}`}
                >
                  <p className="text-text-primary text-[11px] font-medium truncate leading-tight">
                    {timeLabel(a.start_time)} {apptClientName(a)}
                  </p>
                  {height > 34 && (
                    <p className="text-text-secondary text-[11px] truncate leading-tight">
                      {a.services?.name}
                    </p>
                  )}
                  {height > 50 && <MarkerRow a={a} />}
                </button>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
