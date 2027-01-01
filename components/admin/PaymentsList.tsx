"use client";

import { useState, useTransition } from "react";
import { cancelPayment, type PaymentRow } from "@/actions/checkout";
import PaymentLink from "@/components/admin/PaymentLink";
import { KIND_LABEL, METHOD_LABEL, money, type PaymentStatus } from "@/lib/payment-types";

const STATUS: Record<PaymentStatus, [label: string, style: string]> = {
  pending: ["Waiting to be paid", "bg-warning/15 text-warning"],
  paid: ["Paid", "bg-success/15 text-success"],
  cancelled: ["Cancelled", "bg-surface-elevated text-text-muted"],
  refunded: ["Refunded", "bg-surface-elevated text-text-muted"],
};

const when = (iso: string) =>
  new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "America/New_York" });

export default function PaymentsList({ payments, emailReady }: { payments: PaymentRow[]; emailReady: boolean }) {
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isPending, startTransition] = useTransition();

  if (!payments.length) {
    return <p className="glass rounded-xl text-text-muted text-sm text-center py-8">No payments yet.</p>;
  }

  return (
    <ul className="glass rounded-xl divide-y divide-border">
      {payments.map((p) => {
        const [text, style] = STATUS[p.status];
        const code = [p.gift_cards].flat()[0]?.code;
        const free = p.method === "free";
        return (
          <li key={p.id} className="px-4 py-3">
            <div className="flex items-start gap-4">
              <div className="flex-1 min-w-0">
                <p className="text-text-primary text-sm font-medium">{p.customer_name || "Client"}</p>
                <p className="text-text-secondary text-xs mt-0.5">
                  {p.kind === "other" || p.kind === "gift_card" ? p.description : `${KIND_LABEL[p.kind]}: ${p.description}`}
                </p>
                <p className="text-text-muted text-xs mt-0.5">
                  {when(p.paid_at ?? p.created_at)} · {METHOD_LABEL[p.method]}
                </p>
                {code && <p className="font-mono text-gold text-sm mt-1">{code}</p>}
              </div>
              <div className="text-right shrink-0">
                <p className="text-text-primary text-sm font-medium">{money(p.amount_cents)}</p>
                <span className={`inline-block mt-1 text-xs px-2 py-0.5 rounded-full ${style}`}>{free ? "Given" : text}</span>
                {p.status === "paid" && p.refunded_cents > 0 && (
                  <p className="text-text-muted text-xs mt-1">{money(p.refunded_cents)} refunded</p>
                )}
              </div>
            </div>
            {p.status === "pending" && p.method === "card" && (
              <div className="flex flex-wrap items-center gap-3 mt-3">
                <PaymentLink id={p.id} link={`/pay/${p.id}`} canEmail={emailReady && Boolean(p.customer_email)} />
                <button
                  type="button"
                  disabled={isPending}
                  className="text-error text-xs font-medium py-1.5 disabled:opacity-50"
                  onClick={() =>
                    startTransition(async () => {
                      const result = await cancelPayment(p.id);
                      setErrors((prev) => ({ ...prev, [p.id]: "error" in result ? (result.error ?? "") : "" }));
                    })
                  }
                >
                  Cancel link
                </button>
                {errors[p.id] && (
                  <p role="alert" className="text-error text-xs">
                    {errors[p.id]}
                  </p>
                )}
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
