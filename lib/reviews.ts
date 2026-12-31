import "server-only";
import { unstable_cache } from "next/cache";
import { supabaseAdmin } from "@/lib/supabase";

export type ReviewRow = {
  id: string;
  source: "app" | "vagaro";
  name: string;
  clientId: string | null;
  rating: number;
  comment: string | null;
  verified: boolean;
  isPublic: boolean;
  date: string; // YYYY-MM-DD
};

export type PublicReview = Pick<ReviewRow, "id" | "name" | "rating" | "comment" | "date">;

/** Every review in one list: ones left in the app plus the Vagaro history. */
export async function getAllReviews(): Promise<ReviewRow[]> {
  const supabase = supabaseAdmin();
  const [own, imported] = await Promise.all([
    supabase
      .from("reviews")
      .select("id, client_id, rating, comment, is_public, created_at, clients(full_name)"),
    supabase
      .from("imported_reviews")
      .select("id, client_id, reviewer_name, rating, comment, is_verified, is_public, reviewed_on"),
  ]);
  if (own.error) throw new Error(own.error.message);
  if (imported.error) throw new Error(imported.error.message);

  const ownRows = own.data as unknown as Array<{
    id: string;
    client_id: string | null;
    rating: number;
    comment: string | null;
    is_public: boolean;
    created_at: string;
    clients: { full_name: string } | null;
  }>;

  return [
    ...ownRows.map((r) => ({
      id: r.id,
      source: "app" as const,
      name: r.clients?.full_name ?? "Guest",
      clientId: r.client_id,
      rating: r.rating,
      comment: r.comment,
      verified: true, // the app only accepts reviews of completed appointments
      isPublic: r.is_public,
      date: r.created_at.slice(0, 10),
    })),
    ...imported.data.map((r) => ({
      id: r.id as string,
      source: "vagaro" as const,
      name: r.reviewer_name as string,
      clientId: r.client_id as string | null,
      rating: r.rating as number,
      comment: r.comment as string | null,
      verified: r.is_verified as boolean,
      isPublic: r.is_public as boolean,
      date: r.reviewed_on as string,
    })),
  ].sort((a, b) => b.date.localeCompare(a.date));
}

export function averageRating(rows: { rating: number }[]): number {
  if (rows.length === 0) return 0;
  return Math.round((rows.reduce((s, r) => s + r.rating, 0) / rows.length) * 10) / 10;
}

/** "Paris Stroud" → "Paris S.", the way reviews were already shown publicly. */
function publicName(full: string): string {
  if (full === "Anonymous User") return "Anonymous";
  const parts = full.trim().split(/\s+/);
  return parts.length > 1 ? `${parts[0]} ${parts[parts.length - 1][0].toUpperCase()}.` : parts[0];
}

// Shared by every homepage visit; the admin show/hide button refreshes it.
const cachedReviews = unstable_cache(getAllReviews, ["public-reviews"], {
  revalidate: 300,
  tags: ["reviews"],
});

/** Homepage data. Never throws: a database hiccup just hides the section. */
export async function getPublicReviews(): Promise<{
  average: number;
  total: number;
  written: PublicReview[];
}> {
  try {
    const rows = (await cachedReviews()).filter((r) => r.isPublic);
    return {
      average: averageRating(rows),
      total: rows.length,
      written: rows
        .filter((r) => r.comment)
        .map(({ id, name, rating, comment, date }) => ({
          id,
          name: publicName(name),
          rating,
          comment,
          date,
        })),
    };
  } catch (e) {
    console.error("Could not load reviews:", e);
    return { average: 0, total: 0, written: [] };
  }
}
