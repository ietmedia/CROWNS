import { supabaseAdmin } from "@/lib/supabase";
import { appointmentPrice } from "@/lib/appointments";

// ─── Data helpers ─────────────────────────────────────────────────────────────

function fmtRange(start: Date, end: Date) {
  const opts: Intl.DateTimeFormatOptions = { month: "short", day: "numeric", year: "numeric" };
  return `${start.toLocaleDateString("en-US", opts)} – ${end.toLocaleDateString("en-US", opts)}`;
}

function fmt(cents: number) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(cents / 100);
}

const RANGES = [
  { value: "7d", label: "7 Days", days: 7 },
  { value: "30d", label: "30 Days", days: 30 },
  { value: "90d", label: "90 Days", days: 90 },
  { value: "1y", label: "1 Year", days: 365 },
  { value: "all", label: "All Time", days: null },
] as const;
const SALES_LABEL = { package: "Packages", membership: "Memberships", gift_card: "Gift cards", other: "Other" };
type Range = (typeof RANGES)[number]["value"];

// The oldest visit on record (history starts here).
const FIRST_DAY = new Date("2024-07-01T00:00:00Z");

async function getReportData(range: Range) {
  const supabase = supabaseAdmin();
  const end = new Date();
  const days =
    RANGES.find((r) => r.value === range)?.days ??
    Math.ceil((end.getTime() - FIRST_DAY.getTime()) / 86_400_000);
  const start = new Date();
  start.setDate(start.getDate() - days);
  const byMonth = days > 90;

  const [apptResult, staffResult, salesResult] = await Promise.all([
    supabase
      .from("appointments")
      .select(
        "id, status, payment_status, start_time, price_cents, services(id, name, price_cents, deposit_cents), staff(id, name)"
      )
      .gte("start_time", start.toISOString())
      .lte("start_time", end.toISOString())
      .neq("status", "cancelled"),
    supabase
      .from("staff")
      .select("id, name")
      .eq("is_active", true)
      .order("name"),
    supabase
      .from("payments")
      .select("kind, amount_cents, refunded_cents")
      .in("status", ["paid", "refunded"])
      .neq("method", "free")
      .gte("paid_at", start.toISOString()),
  ]);

  // Kept apart from visit revenue: a package is often paid first and used at later visits.
  const sales = { package: 0, membership: 0, gift_card: 0, other: 0 };
  for (const p of (salesResult.data ?? []) as { kind: keyof typeof sales; amount_cents: number; refunded_cents: number }[]) {
    sales[p.kind] += p.amount_cents - p.refunded_cents;
  }

  type ApptRow = {
    id: string;
    status: string;
    payment_status: string;
    start_time: string;
    price_cents: number | null;
    services: { id: string; name: string; price_cents: number; deposit_cents: number } | null;
    staff: { id: string; name: string } | null;
  };

  const appointments = (apptResult.data ?? []) as unknown as ApptRow[];
  const staffList = (staffResult.data ?? []) as { id: string; name: string }[];

  // A visit earned money once it is finished or paid in full.
  const isEarned = (a: ApptRow) => a.status === "completed" || a.payment_status === "fully_paid";
  const completed = appointments.filter(isEarned);
  const confirmed = appointments.filter((a) => a.status === "confirmed" && !isEarned(a));

  // Total revenue from completed (fully paid) + confirmed (deposit paid)
  let totalRevenueCents = 0;
  let completedRevenue = 0;
  let depositRevenue = 0;

  for (const a of completed) {
    const price = appointmentPrice(a);
    completedRevenue += price;
    totalRevenueCents += price;
  }
  for (const a of confirmed) {
    if (a.payment_status !== "deposit_paid") continue;
    const deposit = a.services?.deposit_cents ?? 0;
    depositRevenue += deposit;
    totalRevenueCents += deposit;
  }

  // Revenue by service
  const byService: Record<string, { name: string; count: number; revenue: number }> = {};
  for (const a of completed) {
    const svc = a.services;
    if (!svc) continue;
    if (!byService[svc.id]) byService[svc.id] = { name: svc.name, count: 0, revenue: 0 };
    byService[svc.id].count++;
    byService[svc.id].revenue += appointmentPrice(a);
  }

  // Revenue by staff
  const byStaff: Record<string, { name: string; count: number; revenue: number }> = {};
  for (const a of completed) {
    const stf = a.staff;
    if (!stf) continue;
    if (!byStaff[stf.id]) byStaff[stf.id] = { name: stf.name, count: 0, revenue: 0 };
    byStaff[stf.id].count++;
    byStaff[stf.id].revenue += appointmentPrice(a);
  }

  // Daily revenue for sparkline
  const dailyMap: Record<string, number> = {};
  for (const a of appointments) {
    const day = a.start_time.slice(0, byMonth ? 7 : 10);
    const earned =
      isEarned(a)
        ? appointmentPrice(a)
        : a.payment_status === "deposit_paid"
          && a.status === "confirmed"
          ? (a.services?.deposit_cents ?? 0)
          : 0;
    dailyMap[day] = (dailyMap[day] ?? 0) + earned;
  }

  // Fill all days
  const daily: { date: string; revenue: number }[] = [];
  if (byMonth) {
    const m = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), 1));
    for (; m <= end; m.setUTCMonth(m.getUTCMonth() + 1)) {
      const key = m.toISOString().slice(0, 7);
      daily.push({ date: `${key}-01`, revenue: dailyMap[key] ?? 0 });
    }
  } else {
    for (let i = days - 1; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const key = d.toISOString().slice(0, 10);
      daily.push({ date: key, revenue: dailyMap[key] ?? 0 });
    }
  }

  const noShows = appointments.filter((a) => a.status === "no_show").length;

  return {
    range: fmtRange(start, end),
    totalRevenueCents,
    completedRevenue,
    depositRevenue,
    totalAppointments: appointments.length,
    completedCount: appointments.filter((a) => a.status === "completed").length,
    confirmedCount: confirmed.length,
    noShows,
    byService: Object.values(byService).sort((a, b) => b.revenue - a.revenue),
    byStaff: Object.values(byStaff).sort((a, b) => b.revenue - a.revenue),
    daily,
    byMonth,
    staffList,
    sales,
  };
}

// ─── Mini bar chart component ─────────────────────────────────────────────────

function dayLabel(date: string, byMonth: boolean) {
  return new Date(date + "T12:00:00").toLocaleDateString(
    "en-US",
    byMonth ? { month: "short", year: "numeric" } : { month: "short", day: "numeric" }
  );
}

function MiniBarChart({ daily, byMonth }: { daily: { date: string; revenue: number }[]; byMonth: boolean }) {
  const max = Math.max(...daily.map((d) => d.revenue), 1);
  return (
    <div className="flex items-end gap-0.5 h-16">
      {daily.map((d) => {
        const pct = (d.revenue / max) * 100;
        const dateLabel = dayLabel(d.date, byMonth);
        return (
          <div
            key={d.date}
            title={`${dateLabel}: ${fmt(d.revenue)}`}
            className="flex-1 bg-gold/60 hover:bg-gold rounded-sm transition-colors cursor-default"
            style={{ height: `${Math.max(pct, 2)}%` }}
          />
        );
      })}
    </div>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ range?: string }>;
}) {
  const params = await searchParams;
  const range: Range = RANGES.find((r) => r.value === params.range)?.value ?? "30d";

  const data = await getReportData(range);

  return (
    <div className="max-w-5xl">
      {/* Header */}
      <div className="flex items-start justify-between flex-wrap gap-4 mb-8">
        <div>
          <h1 className="font-display text-4xl text-text-primary mb-1">Revenue Reports</h1>
          <p className="text-text-muted text-sm">{data.range}</p>
        </div>

        {/* Range picker */}
        <div className="flex rounded-full border border-border-light p-1">
          {RANGES.map((r) => (
            <a
              key={r.value}
              href={`?range=${r.value}`}
              className={`px-4 py-1.5 rounded-full text-xs font-medium transition-all ${
                range === r.value
                  ? "bg-accent text-accent-foreground"
                  : "text-text-muted hover:text-text-secondary"
              }`}
            >
              {r.label}
            </a>
          ))}
        </div>
      </div>

      {/* KPI cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-8">
        {[
          { label: "Total Revenue", value: fmt(data.totalRevenueCents) },
          { label: "Appointments", value: data.totalAppointments.toString() },
          { label: "Completed", value: data.completedCount.toString() },
          { label: "No-Shows", value: data.noShows.toString() },
        ].map((kpi) => (
          <div key={kpi.label} className="glass rounded-xl p-4 text-center">
            <p className="text-gold text-2xl font-display">{kpi.value}</p>
            <p className="text-text-muted text-xs mt-1">{kpi.label}</p>
          </div>
        ))}
      </div>

      {/* Revenue breakdown */}
      {data.totalRevenueCents > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-6">
          <div className="glass rounded-xl p-4">
            <p className="text-text-muted text-xs uppercase tracking-widest mb-1">
              Completed Revenue
            </p>
            <p className="text-text-primary text-xl font-display">
              {fmt(data.completedRevenue)}
            </p>
          </div>
          <div className="glass rounded-xl p-4">
            <p className="text-text-muted text-xs uppercase tracking-widest mb-1">
              Deposits Collected
            </p>
            <p className="text-text-primary text-xl font-display">
              {fmt(data.depositRevenue)}
            </p>
          </div>
        </div>
      )}

      {Object.values(data.sales).some(Boolean) && (
        <div className="glass rounded-xl p-4 mb-6">
          <p className="text-text-muted text-xs uppercase tracking-widest mb-3">Taken at checkout</p>
          <dl className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            {(Object.keys(data.sales) as (keyof typeof data.sales)[]).map((kind) => (
              <div key={kind}>
                <dt className="text-text-muted text-xs">{SALES_LABEL[kind]}</dt>
                <dd className="text-text-primary text-xl">{fmt(data.sales[kind])}</dd>
              </div>
            ))}
          </dl>
          <p className="text-text-muted text-xs mt-3">Not added to Total Revenue, which counts visits.</p>
        </div>
      )}

      {/* Daily chart */}
      <div className="glass rounded-xl p-6 mb-6">
        <p className="text-text-muted text-xs uppercase tracking-widest mb-4">
          {data.byMonth ? "Monthly" : "Daily"} Revenue
        </p>
        <MiniBarChart daily={data.daily} byMonth={data.byMonth} />
        <div className="flex justify-between mt-1">
          <span className="text-text-muted text-xs">
            {data.daily[0] && dayLabel(data.daily[0].date, data.byMonth)}
          </span>
          <span className="text-text-muted text-xs">Today</span>
        </div>
      </div>

      {/* By service + by staff */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
        {/* Revenue by service */}
        <div className="glass rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-border">
            <h2 className="text-text-primary font-medium text-sm uppercase tracking-widest">
              By Service
            </h2>
          </div>
          {data.byService.length === 0 ? (
            <p className="text-text-muted text-xs px-5 py-6">No completed appointments.</p>
          ) : (
            <ul className="divide-y divide-border">
              {data.byService.slice(0, 8).map((s) => (
                <li key={s.name} className="flex items-center justify-between px-5 py-3">
                  <div>
                    <p className="text-text-primary text-sm">{s.name}</p>
                    <p className="text-text-muted text-xs">{s.count} booking{s.count !== 1 ? "s" : ""}</p>
                  </div>
                  <span className="text-gold text-sm font-medium">{fmt(s.revenue)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Revenue by staff */}
        <div className="glass rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-border">
            <h2 className="text-text-primary font-medium text-sm uppercase tracking-widest">
              By Stylist
            </h2>
          </div>
          {data.byStaff.length === 0 ? (
            <p className="text-text-muted text-xs px-5 py-6">No completed appointments.</p>
          ) : (
            <ul className="divide-y divide-border">
              {data.byStaff.map((s) => (
                <li key={s.name} className="flex items-center justify-between px-5 py-3">
                  <div>
                    <p className="text-text-primary text-sm">{s.name}</p>
                    <p className="text-text-muted text-xs">{s.count} completed</p>
                  </div>
                  <span className="text-gold text-sm font-medium">{fmt(s.revenue)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
