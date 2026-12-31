"use client";

import { useState, useTransition } from "react";
import { updateAppointmentStatus, chargeNoShow } from "@/actions/admin";
import {
  STATUS_TRANSITIONS,
  type AppointmentStatus,
  isAppointmentStatus,
} from "@/lib/appointments";
import StatusBadge from "./StatusBadge";

/** Friendlier button verbs than the raw status labels. */
const ACTION_VERB: Record<AppointmentStatus, string> = {
  requested: "Reopen",
  accepted: "Accept",
  awaiting_confirmation: "Await Confirm",
  confirmed: "Confirm",
  checked_in: "Check In",
  in_progress: "Start",
  completed: "Complete",
  no_show: "No-Show",
  cancelled: "Cancel",
};

export default function StatusUpdater({
  appointmentId,
  status,
}: {
  appointmentId: string;
  status: string;
}) {
  const [current, setCurrent] = useState(status);
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const nexts: AppointmentStatus[] = isAppointmentStatus(current)
    ? STATUS_TRANSITIONS[current]
    : [];

  function handleUpdate(next: AppointmentStatus) {
    setError(null);
    startTransition(async () => {
      const result =
        next === "no_show"
          ? await chargeNoShow(appointmentId)
          : await updateAppointmentStatus(appointmentId, next);

      if (result.error) {
        setError(result.error);
      } else {
        setCurrent(next);
      }
    });
  }

  return (
    <div className="flex items-center gap-2 flex-wrap">
      <StatusBadge status={current} />
      {nexts.map((next) => (
        <button
          key={next}
          disabled={isPending}
          onClick={() => handleUpdate(next)}
          className={`text-xs px-2.5 py-1 rounded-full border transition-all disabled:opacity-50 ${
            next === "no_show"
              ? "border-red-500/40 text-red-400 hover:bg-red-500/10"
              : next === "cancelled"
              ? "border-white/20 text-white/50 hover:bg-white/5"
              : "border-gold/40 text-gold hover:bg-gold/10"
          }`}
        >
          {isPending ? "…" : ACTION_VERB[next]}
        </button>
      ))}
      {error && <span className="text-red-400 text-xs">{error}</span>}
    </div>
  );
}
