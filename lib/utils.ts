export function formatCents(cents: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 0,
  }).format(cents / 100);
}

// Always the salon's clock, whatever time zone the browser or server is in.
const timeZone = "America/New_York";

export function formatDate(iso: string): string {
  return new Intl.DateTimeFormat("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone,
  }).format(new Date(iso));
}

export function formatTime(iso: string): string {
  return new Intl.DateTimeFormat("en-US", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone,
  }).format(new Date(iso));
}

export function formatDateTime(iso: string): string {
  return `${formatDate(iso)} at ${formatTime(iso)}`;
}

/** 210 → "3 hr 30 min" */
export function formatMinutes(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return [h && `${h} hr`, (m || !h) && `${m} min`].filter(Boolean).join(" ");
}

/** What a customer sees as the price: "$105", "From $65", or "Price varies". */
export function servicePrice(s: { price_cents: number; price_is_from?: boolean }): string {
  if (s.price_cents <= 0) return "Price varies";
  return `${s.price_is_from ? "From " : ""}${formatCents(s.price_cents)}`;
}

export function cn(...classes: (string | undefined | false | null)[]): string {
  return classes.filter(Boolean).join(" ");
}
