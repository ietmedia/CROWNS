"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import type { ClientMembership } from "@/actions/memberships";

function fmtDate(iso: string) {
  return new Date(iso + "T12:00:00").toLocaleDateString("en-US", {
    month: "long", day: "numeric", year: "numeric",
  });
}

export default function MembershipPortal({
  currentMembership,
  cancelFn,
}: {
  currentMembership: ClientMembership | null;
  cancelFn: (id: string) => Promise<{ success?: boolean; error?: string }>;
}) {
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const plan = currentMembership?.memberships ?? null;

  function handleCancel() {
    if (!currentMembership) return;
    setError(null);
    startTransition(async () => {
      const result = await cancelFn(currentMembership.id);
      if (result.error) setError(result.error);
      else setConfirmCancel(false);
    });
  }

  if (currentMembership) {
    return (
      <div className="space-y-6">
        {/* Current membership card */}
        <div className="glass-gold rounded-2xl p-8">
          <p className="text-text-muted text-xs uppercase tracking-widest mb-2">Active Membership</p>
          <h2 className="font-display text-3xl text-gradient-gold mb-1">{currentMembership.plan_name ?? plan?.name ?? "Your membership"}</h2>
          {plan?.description && (
            <p className="text-text-secondary text-sm mb-4">{plan.description}</p>
          )}
          {plan && plan.features.length > 0 && (
            <ul className="space-y-2 mb-6">
              {plan.features.map((f, i) => (
                <li key={i} className="flex items-start gap-2 text-text-secondary text-sm">
                  <span className="text-gold mt-0.5">✓</span>
                  <span>{f}</span>
                </li>
              ))}
            </ul>
          )}
          {currentMembership.status === "past_due" && (
            <p className="text-error text-sm mb-4">
              Your last payment didn&rsquo;t go through. Please call or text 470-495-8894.
            </p>
          )}
          <div className="flex items-center gap-4 pt-4 border-t border-gold/20 text-xs text-text-muted">
            <span>Member since {fmtDate(currentMembership.started_at.slice(0, 10))}</span>
            {currentMembership.next_billing_date && (
              <span>Next billing {fmtDate(currentMembership.next_billing_date)}</span>
            )}
          </div>
        </div>

        {error && <p className="text-error text-sm">{error}</p>}

        {/* Cancel */}
        {!confirmCancel ? (
          <button
            onClick={() => setConfirmCancel(true)}
            className="text-text-muted text-sm hover:text-error transition-colors"
          >
            Cancel membership
          </button>
        ) : (
          <div className="glass rounded-xl p-4 flex items-center gap-4">
            <p className="text-text-secondary text-sm flex-1">
              Cancel your membership? Access ends immediately.
            </p>
            <button
              onClick={handleCancel}
              disabled={isPending}
              className="text-error text-sm font-medium hover:opacity-80 transition-opacity disabled:opacity-50"
            >
              {isPending ? "Cancelling…" : "Confirm"}
            </button>
            <button
              onClick={() => setConfirmCancel(false)}
              className="text-text-muted text-sm hover:text-text-secondary transition-colors"
            >
              Keep it
            </button>
          </div>
        )}
      </div>
    );
  }

  // Prices are never shown here: Ashley builds each plan with the client in person.
  return (
    <div className="glass-gold rounded-2xl p-8">
      <h2 className="font-display text-3xl text-text-primary mb-3">Made for you, in person</h2>
      <p className="text-text-secondary leading-relaxed mb-8">
        Memberships and packages are available, and each one is customized. Start with the
        Enchanted Experience, your first consultation with Ashley. You&rsquo;ll go over exactly what
        your hair needs, and Ashley will put together the plan that fits you.
      </p>
      <Link
        href="/book?category=New%20Client%20Directory"
        className="inline-block bg-accent text-accent-foreground rounded-full px-8 py-3.5 text-sm font-medium hover:bg-gold-light transition-colors"
      >
        Book Your Enchanted Experience
      </Link>
    </div>
  );
}
