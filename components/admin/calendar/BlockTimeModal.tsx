"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createBlockedTime } from "@/actions/admin";
import { salonInstant, parseHM } from "@/lib/salon-time";

export default function BlockTimeModal({
  open,
  onClose,
  staff,
  prefillDate,
  prefillTime, // "HH:MM"
}: {
  open: boolean;
  onClose: () => void;
  staff: { id: string; name: string }[];
  prefillDate?: string;
  prefillTime?: string;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [staffId, setStaffId] = useState<string>("");
  const [date, setDate] = useState(prefillDate ?? "");
  const [start, setStart] = useState(prefillTime ?? "12:00");
  const [end, setEnd] = useState(() => {
    const mins = Math.min(parseHM(prefillTime ?? "12:00") + 60, 23 * 60 + 45);
    return `${String(Math.floor(mins / 60)).padStart(2, "0")}:${String(mins % 60).padStart(2, "0")}`;
  });
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  function submit() {
    setError(null);
    if (!date) return setError("Pick a date.");
    if (parseHM(end) <= parseHM(start)) return setError("End must be after start.");
    startTransition(async () => {
      const res = await createBlockedTime({
        staffId: staffId || null,
        startTime: salonInstant(date, parseHM(start)),
        endTime: salonInstant(date, parseHM(end)),
        reason,
      });
      if (res.error) return setError(res.error);
      router.refresh();
      onClose();
    });
  }

  return (
    <>
      <div className="fixed inset-0 bg-black/50 z-50" onClick={onClose} />
      <div className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-50 w-full max-w-sm glass rounded-2xl p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-display text-xl text-text-primary">Personal Task</h2>
          <button
            onClick={onClose}
            className="text-text-muted hover:text-text-primary text-xl leading-none"
          >
            ×
          </button>
        </div>

        <div className="space-y-3 text-sm">
          <label className="block">
            <span className="text-text-muted text-xs">Who</span>
            <select
              value={staffId}
              onChange={(e) => setStaffId(e.target.value)}
              className="w-full bg-surface-card border border-border-light rounded-lg px-3 py-2 text-text-primary mt-1"
            >
              <option value="">Whole salon</option>
              {staff.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>

          <label className="block">
            <span className="text-text-muted text-xs">Date</span>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full bg-surface-card border border-border-light rounded-lg px-3 py-2 text-text-primary mt-1"
            />
          </label>

          <div className="grid grid-cols-2 gap-2">
            <label className="block">
              <span className="text-text-muted text-xs">From</span>
              <input
                type="time"
                value={start}
                onChange={(e) => setStart(e.target.value)}
                className="w-full bg-surface-card border border-border-light rounded-lg px-3 py-2 text-text-primary mt-1"
              />
            </label>
            <label className="block">
              <span className="text-text-muted text-xs">To</span>
              <input
                type="time"
                value={end}
                onChange={(e) => setEnd(e.target.value)}
                className="w-full bg-surface-card border border-border-light rounded-lg px-3 py-2 text-text-primary mt-1"
              />
            </label>
          </div>

          <label className="block">
            <span className="text-text-muted text-xs">Reason (optional)</span>
            <input
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Lunch, class, personal…"
              className="w-full bg-surface-card border border-border-light rounded-lg px-3 py-2 text-text-primary placeholder:text-text-muted mt-1"
            />
          </label>

          {error && <p className="text-error text-xs">{error}</p>}

          <div className="flex items-center gap-3 pt-1">
            <button
              onClick={submit}
              disabled={isPending}
              className="bg-accent text-accent-foreground rounded-lg px-4 py-2 text-sm font-medium hover:bg-gold-light transition-colors disabled:opacity-50"
            >
              {isPending ? "Saving…" : "Save"}
            </button>
            <button
              onClick={onClose}
              className="text-text-muted text-sm hover:text-text-secondary"
            >
              Cancel
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
