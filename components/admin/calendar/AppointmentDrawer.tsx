"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  rescheduleAppointment,
  updateAppointmentAdminNotes,
} from "@/actions/admin";
import { statusLabel } from "@/lib/appointments";
import { salonYMD, salonMinutes, salonInstant, parseHM } from "@/lib/salon-time";
import StatusUpdater from "@/components/admin/StatusUpdater";
import { apptClientName, sourceIcon, type CalendarAppointment } from "./shared";

function toTimeInput(mins: number) {
  return `${String(Math.floor(mins / 60)).padStart(2, "0")}:${String(mins % 60).padStart(2, "0")}`;
}

export default function AppointmentDrawer({
  appt,
  staff,
  onClose,
}: {
  appt: CalendarAppointment | null;
  staff: { id: string; name: string }[];
  onClose: () => void;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [note, setNote] = useState(appt?.admin_notes ?? "");
  const [noteSaved, setNoteSaved] = useState(false);

  const [showReschedule, setShowReschedule] = useState(false);
  const [rDate, setRDate] = useState(appt ? salonYMD(appt.start_time) : "");
  const [rTime, setRTime] = useState(
    appt ? toTimeInput(salonMinutes(appt.start_time)) : "09:00"
  );
  const [rStaff, setRStaff] = useState(appt?.staff?.id ?? "");
  const [error, setError] = useState<string | null>(null);

  if (!appt) return null;

  // The visit's own length: extras, or an edited time, can make it longer.
  const durationMin = Math.round(
    (new Date(appt.end_time).getTime() - new Date(appt.start_time).getTime()) / 60000
  );
  const extras = (appt.appointment_addons ?? []).flatMap((a) => a.services?.name ?? []);

  function saveNote() {
    setError(null);
    startTransition(async () => {
      const res = await updateAppointmentAdminNotes(appt!.id, note);
      if (res.error) setError(res.error);
      else {
        setNoteSaved(true);
        setTimeout(() => setNoteSaved(false), 2500);
        router.refresh();
      }
    });
  }

  function doReschedule() {
    setError(null);
    // Interpret the date + time pickers as salon-local wall time.
    const startISO = salonInstant(rDate, parseHM(rTime));
    const endISO = new Date(
      new Date(startISO).getTime() + durationMin * 60000
    ).toISOString();
    startTransition(async () => {
      const res = await rescheduleAppointment({
        id: appt!.id,
        startTime: startISO,
        endTime: endISO,
        staffId: rStaff || null,
      });
      if (res.error) setError(res.error);
      else {
        setShowReschedule(false);
        router.refresh();
        onClose();
      }
    });
  }

  return (
    <>
      <div className="fixed inset-0 bg-black/40 z-40" onClick={onClose} />
      <aside className="fixed right-0 top-0 h-full w-full max-w-md bg-surface border-l border-border z-50 overflow-y-auto">
        <div className="px-6 py-5 border-b border-border flex items-start justify-between">
          <div>
            <p className="font-display text-2xl text-text-primary">
              {apptClientName(appt)}
            </p>
            <p className="text-text-muted text-xs mt-1">
              {sourceIcon(appt.booking_source)} booked ·{" "}
              {appt.booking_source ?? "online"}
            </p>
          </div>
          <button
            onClick={onClose}
            className="text-text-muted hover:text-text-primary text-xl leading-none"
          >
            ×
          </button>
        </div>

        <div className="px-6 py-5 space-y-5 text-sm">
          <Field label="Service" value={appt.services?.name ?? "—"} />
          {extras.length > 0 && <Field label="Extras" value={extras.join(", ")} />}
          <Field
            label="When"
            value={new Date(appt.start_time).toLocaleString("en-US", {
              weekday: "short",
              month: "short",
              day: "numeric",
              hour: "numeric",
              minute: "2-digit",
              hour12: true,
              timeZone: "America/New_York",
            })}
          />
          <Field label="Duration" value={`${durationMin} min`} />
          <Field label="Stylist" value={appt.staff?.name ?? "Any"} />
          {(appt.clients?.phone || appt.guest_phone) && (
            <Field
              label="Phone"
              value={appt.clients?.phone ?? appt.guest_phone ?? ""}
            />
          )}
          <Field
            label="Payment"
            value={appt.payment_status.replace(/_/g, " ")}
          />

          <div>
            <p className="text-text-muted text-xs uppercase tracking-widest mb-2">
              Status — {statusLabel(appt.status)}
            </p>
            <StatusUpdater appointmentId={appt.id} status={appt.status} />
          </div>

          {/* Reschedule */}
          <div className="pt-2 border-t border-border-light">
            {!showReschedule ? (
              <button
                onClick={() => setShowReschedule(true)}
                className="text-gold text-xs hover:opacity-80 transition-opacity"
              >
                Reschedule / reassign →
              </button>
            ) : (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-2">
                  <label className="block">
                    <span className="text-text-muted text-xs">Date</span>
                    <input
                      type="date"
                      value={rDate}
                      onChange={(e) => setRDate(e.target.value)}
                      className="w-full bg-surface-card border border-border-light rounded-lg px-2 py-1.5 text-text-primary text-sm mt-1"
                    />
                  </label>
                  <label className="block">
                    <span className="text-text-muted text-xs">Time</span>
                    <input
                      type="time"
                      value={rTime}
                      onChange={(e) => setRTime(e.target.value)}
                      className="w-full bg-surface-card border border-border-light rounded-lg px-2 py-1.5 text-text-primary text-sm mt-1"
                    />
                  </label>
                </div>
                <label className="block">
                  <span className="text-text-muted text-xs">Stylist</span>
                  <select
                    value={rStaff}
                    onChange={(e) => setRStaff(e.target.value)}
                    className="w-full bg-surface-card border border-border-light rounded-lg px-2 py-1.5 text-text-primary text-sm mt-1"
                  >
                    <option value="">Any</option>
                    {staff.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </label>
                <div className="flex items-center gap-3">
                  <button
                    onClick={doReschedule}
                    disabled={isPending}
                    className="bg-accent text-accent-foreground rounded-lg px-3 py-1.5 text-xs font-medium hover:bg-gold-light transition-colors disabled:opacity-50"
                  >
                    {isPending ? "Saving…" : "Save"}
                  </button>
                  <button
                    onClick={() => setShowReschedule(false)}
                    className="text-text-muted text-xs hover:text-text-secondary"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Note */}
          <div className="pt-2 border-t border-border-light">
            <p className="text-text-muted text-xs uppercase tracking-widest mb-2">
              Internal note
            </p>
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              rows={4}
              placeholder="Only staff can see this…"
              className="w-full bg-surface-card border border-border-light rounded-lg px-3 py-2 text-text-primary text-sm placeholder:text-text-muted focus:outline-none focus:ring-1 focus:ring-gold resize-none"
            />
            <div className="flex items-center gap-3 mt-2">
              <button
                onClick={saveNote}
                disabled={isPending}
                className="bg-accent text-accent-foreground rounded-lg px-3 py-1.5 text-xs font-medium hover:bg-gold-light transition-colors disabled:opacity-50"
              >
                {isPending ? "Saving…" : "Save note"}
              </button>
              {noteSaved && <span className="text-success text-xs">Saved</span>}
            </div>
          </div>

          {appt.intake_notes && (
            <div className="pt-2 border-t border-border-light">
              <p className="text-text-muted text-xs uppercase tracking-widest mb-1">
                Client note at booking
              </p>
              <p className="text-text-secondary text-sm whitespace-pre-wrap">
                {appt.intake_notes}
              </p>
            </div>
          )}

          {error && <p className="text-error text-xs">{error}</p>}
        </div>
      </aside>
    </>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-4">
      <span className="text-text-muted text-xs uppercase tracking-widest">
        {label}
      </span>
      <span className="text-text-primary text-sm text-right capitalize">
        {value}
      </span>
    </div>
  );
}
