"use client";

import { useState, useTransition } from "react";
import { setReviewVisibility } from "@/actions/reviews";

export default function ReviewVisibilityButton({
  id,
  source,
  isPublic,
}: {
  id: string;
  source: "app" | "vagaro";
  isPublic: boolean;
}) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  return (
    <div className="shrink-0 text-right">
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            const res = await setReviewVisibility(id, source, !isPublic);
            setError(res.error ?? null);
          })
        }
        className="border border-border-light rounded px-3 py-1.5 text-sm text-text-primary hover:bg-surface-elevated disabled:opacity-50"
      >
        {isPublic ? "Hide" : "Show"}
      </button>
      <p className="mt-1 text-xs text-text-muted">
        {isPublic ? "On the website" : "Hidden"}
      </p>
      {error && <p className="mt-1 text-xs text-error">{error}</p>}
    </div>
  );
}
