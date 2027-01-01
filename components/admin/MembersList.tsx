"use client";

import { useState, useTransition } from "react";
import { recordMembershipPayment } from "@/actions/checkout";
import { cancelClientMembership, type getAdminClientMemberships } from "@/actions/memberships";
import { everyInterval, money } from "@/lib/payment-types";

type Member = Awaited<ReturnType<typeof getAdminClientMemberships>>["data"][number];

const day = (iso: string) =>
  new Date(iso.length === 10 ? `${iso}T12:00:00Z` : iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "America/New_York" });

const STATUS: Record<string, [string, string]> = {
  active: ["Active", "bg-success/15 text-success"],
  past_due: ["Card didn't go through", "bg-error/15 text-error"],
  cancelled: ["Cancelled", "bg-surface-elevated text-text-muted"],
};

/** Clients on a membership: what they pay, when next, and ending it. */
export default function MembersList({ members }: { members: Member[] }) {
  const [confirming, setConfirming] = useState<string | null>(null);
  const [paying, setPaying] = useState<string | null>(null);
  const [error, setError] = useState<{ id: string; text: string } | null>(null);
  const [isPending, startTransition] = useTransition();

  function run(id: string, action: () => Promise<{ error?: string; success?: boolean }>) {
    setError(null);
    startTransition(async () => {
      const result = await action();
      if (result.error) setError({ id, text: result.error });
      setConfirming(null);
      setPaying(null);
    });
  }

  const link = "text-xs font-medium py-1 disabled:opacity-50";
  return (
    <ul className="glass rounded-xl divide-y divide-border">
      {members.map((m) => {
        const price = m.price_cents ?? m.memberships?.price_cents ?? 0;
        const [text, style] = STATUS[m.status] ?? [m.status, "bg-surface-elevated text-text-muted"];
        const open = m.status !== "cancelled";
        return (
          <li key={m.id} className="px-4 py-3 flex flex-wrap items-start gap-x-4 gap-y-2">
            <div className="flex-1 min-w-48">
              <p className="text-text-primary text-sm font-medium">{m.clients?.full_name ?? "Client"}</p>
              <p className="text-text-secondary text-xs mt-0.5">
                {m.plan_name ?? m.memberships?.name ?? "Membership"}, {money(price)} {everyInterval(m.billing_interval)}
              </p>
              <p className="text-text-muted text-xs mt-0.5">
                Since {day(m.started_at)}
                {open && m.next_billing_date && ` · Next ${m.stripe_subscription_id ? "card charge" : "payment due"} ${day(m.next_billing_date)}`}
              </p>
              {error?.id === m.id && (
                <p role="alert" className="text-error text-xs mt-1">
                  {error.text}
                </p>
              )}
            </div>
            <div className="flex flex-col items-end gap-1">
              <span className={`text-xs px-2 py-0.5 rounded-full ${style}`}>{text}</span>
              {open && confirming === m.id ? (
                <div className="flex gap-3">
                  <button type="button" disabled={isPending} className={`${link} text-error`} onClick={() => run(m.id, () => cancelClientMembership(m.id))}>
                    {isPending ? "Cancelling…" : "Yes, cancel it"}
                  </button>
                  <button type="button" className={`${link} text-text-secondary`} onClick={() => setConfirming(null)}>
                    Keep it
                  </button>
                </div>
              ) : open && paying === m.id ? (
                <div className="flex gap-3">
                  <button type="button" disabled={isPending} className={`${link} text-gold`} onClick={() => run(m.id, () => recordMembershipPayment(m.id, "cash"))}>
                    Cash
                  </button>
                  <button type="button" disabled={isPending} className={`${link} text-gold`} onClick={() => run(m.id, () => recordMembershipPayment(m.id, "other"))}>
                    Zelle, Cash App or other
                  </button>
                  <button type="button" className={`${link} text-text-secondary`} onClick={() => setPaying(null)}>
                    Back
                  </button>
                </div>
              ) : (
                open && (
                  <div className="flex gap-3">
                    {!m.stripe_subscription_id && m.price_cents !== null && (
                      <button type="button" className={`${link} text-gold`} onClick={() => setPaying(m.id)}>
                        Record payment
                      </button>
                    )}
                    <button type="button" className={`${link} text-text-secondary`} onClick={() => setConfirming(m.id)}>
                      Cancel
                    </button>
                  </div>
                )
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
