"use client";

import { useState } from "react";
import type { PublicReview } from "@/lib/reviews";

const PAGE = 6;

export default function Reviews({
  average,
  total,
  written,
}: {
  average: number;
  total: number;
  written: PublicReview[];
}) {
  const [shown, setShown] = useState(PAGE);
  if (total === 0) return null;

  return (
    <section id="reviews" className="py-32 px-6 bg-surface">
      <div className="max-w-6xl mx-auto">
        <div className="text-center mb-14">
          <h2
            className="font-display text-text-primary"
            style={{ fontSize: "clamp(2.5rem, 5vw, 4.5rem)" }}
          >
            What Clients <span className="text-gradient-gold italic">Say</span>
          </h2>
          <p className="mt-4 text-gold-light text-2xl" aria-hidden="true">
            {"★".repeat(Math.round(average))}
          </p>
          <p className="mt-2 text-text-secondary">
            {average.toFixed(1)} out of 5 from {total} client reviews
          </p>
        </div>

        <div className="columns-1 md:columns-2 lg:columns-3 gap-6">
          {written.slice(0, shown).map((r) => (
            <figure key={r.id} className="glass-gold rounded-2xl p-6 mb-6 break-inside-avoid">
              <p className="text-gold-light" aria-label={`${r.rating} out of 5 stars`}>
                {"★".repeat(r.rating)}
              </p>
              <blockquote className="mt-3 text-text-primary text-sm leading-relaxed">
                {r.comment}
              </blockquote>
              <figcaption className="mt-4 text-sm text-text-secondary">
                {r.name},{" "}
                {new Date(`${r.date}T12:00:00`).toLocaleDateString("en-US", {
                  month: "long",
                  year: "numeric",
                })}
              </figcaption>
            </figure>
          ))}
        </div>

        {shown < written.length && (
          <div className="text-center mt-8">
            <button
              type="button"
              onClick={() => setShown((n) => n + PAGE * 2)}
              className="px-8 py-3 rounded-full border border-border-gold text-gold-light text-sm hover:bg-gold/10"
            >
              Show more reviews
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
