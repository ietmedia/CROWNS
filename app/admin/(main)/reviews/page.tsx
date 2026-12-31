import Link from "next/link";
import { averageRating, getAllReviews } from "@/lib/reviews";
import ReviewVisibilityButton from "@/components/admin/ReviewVisibilityButton";

const fmtDate = (ymd: string) =>
  new Date(`${ymd}T12:00:00`).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });

export default async function AdminReviewsPage() {
  const reviews = await getAllReviews();

  return (
    <div>
      <h1 className="font-display text-text-primary mb-4">Reviews Management</h1>

      <div className="flex items-center justify-between rounded-lg px-4 py-3 mb-6 text-sm font-medium text-[#fff] bg-[linear-gradient(90deg,#8F5F96,#2F8488)]">
        <span>Average Overall Rating</span>
        <span>
          {averageRating(reviews).toFixed(1)} Stars · {reviews.length} reviews
        </span>
      </div>

      <div className="space-y-3">
        {reviews.map((r) => (
          <article key={r.id} className="glass rounded-lg p-5 flex gap-4">
            <div className="flex-1 min-w-0">
              <p className="font-semibold text-text-primary">{fmtDate(r.date)}</p>
              <p className="text-sm text-text-primary">
                {r.clientId ? (
                  <Link href={`/admin/clients/${r.clientId}`} className="hover:text-gold underline">
                    {r.name}
                  </Link>
                ) : (
                  r.name
                )}
                {r.verified && <span className="ml-2 text-success">✓ Verified</span>}
                <span className="ml-2 text-text-muted">
                  {r.source === "vagaro" ? "From Vagaro" : "From the app"}
                </span>
              </p>
              <p className="my-1 text-[#D99A00]" aria-label={`${r.rating} out of 5 stars`}>
                {"★".repeat(r.rating)}
                {"☆".repeat(5 - r.rating)}
              </p>
              {r.comment && <p className="text-sm text-text-secondary">{r.comment}</p>}
            </div>
            <ReviewVisibilityButton id={r.id} source={r.source} isPublic={r.isPublic} />
          </article>
        ))}
      </div>
    </div>
  );
}
