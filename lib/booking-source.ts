// Where a booking came from. Stored in `appointments.booking_source` (free text,
// default 'online'). One place for the list, labels, and icons.

export const BOOKING_SOURCES = [
  "online",
  "admin",
  "walk_in",
  "phone",
  "instagram",
  "google",
  "facebook",
  "yelp",
  "marketplace",
] as const;

export type BookingSource = (typeof BOOKING_SOURCES)[number];

export const SOURCE_LABEL: Record<BookingSource, string> = {
  online: "Online",
  admin: "Admin",
  walk_in: "Walk-in",
  phone: "Phone",
  instagram: "Instagram",
  google: "Google",
  facebook: "Facebook",
  yelp: "Yelp",
  marketplace: "Marketplace",
};

export const SOURCE_ICON: Record<BookingSource, string> = {
  online: "🌐",
  admin: "🗂️",
  walk_in: "🚶",
  phone: "📞",
  instagram: "📸",
  google: "🔎",
  facebook: "👍",
  yelp: "⭐",
  marketplace: "🛍️",
};

export function sourceLabel(s: string | null | undefined): string {
  return (SOURCE_LABEL as Record<string, string>)[s ?? "online"] ?? "Online";
}

export function sourceIcon(s: string | null | undefined): string {
  return (SOURCE_ICON as Record<string, string>)[s ?? "online"] ?? "🌐";
}
