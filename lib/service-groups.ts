/** Services grouped by category, in the order Ashley's menu lists them. */

/** Names the app used before Ashley's own Vagaro categories were copied over. */
const LEGACY_LABELS: Record<string, string> = {
  hair: "Hair",
  color: "Color",
  nails: "Nails",
  skin: "Skin & Scalp",
  other: "Other",
};

export const categoryLabel = (category: string) => LEGACY_LABELS[category] ?? category;

export type ServiceGroup<T> = { category: string; label: string; services: T[] };

/** `services` must already be in menu order; categories follow their first service. */
export function groupServices<T extends { category: string }>(services: T[]): ServiceGroup<T>[] {
  const groups = new Map<string, ServiceGroup<T>>();
  for (const s of services) {
    const group = groups.get(s.category);
    if (group) group.services.push(s);
    else groups.set(s.category, { category: s.category, label: categoryLabel(s.category), services: [s] });
  }
  return [...groups.values()];
}
