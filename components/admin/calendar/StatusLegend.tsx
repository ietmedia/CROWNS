"use client";

import { APPOINTMENT_STATUSES, STATUS_COLOR, STATUS_LABEL } from "@/lib/appointments";

export default function StatusLegend() {
  return (
    <div className="glass rounded-xl p-4 w-56 shadow-xl">
      <p className="text-text-muted text-xs uppercase tracking-widest mb-3">
        Status legend
      </p>
      <div className="space-y-2">
        {APPOINTMENT_STATUSES.map((s) => (
          <div key={s} className="flex items-center gap-2">
            <span
              className="w-3 h-3 rounded-full shrink-0"
              style={{ background: STATUS_COLOR[s].dot }}
            />
            <span className="text-text-secondary text-xs">{STATUS_LABEL[s]}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
