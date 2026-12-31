import { STATUS_COLOR, statusLabel, isAppointmentStatus } from "@/lib/appointments";

export default function StatusBadge({ status }: { status: string }) {
  const chip = isAppointmentStatus(status)
    ? STATUS_COLOR[status].chip
    : "bg-white/10 text-white/40 border-white/10";

  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs border ${chip}`}
    >
      {statusLabel(status)}
    </span>
  );
}
