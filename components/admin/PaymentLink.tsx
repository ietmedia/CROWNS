"use client";

import { useState, useTransition } from "react";
import { emailPaymentLink } from "@/actions/checkout";

/** Open, copy or email a link the client pays with. */
export default function PaymentLink({ id, link, canEmail }: { id: string; link: string; canEmail: boolean }) {
  const [note, setNote] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const button = "rounded-full border border-border-gold text-gold px-4 py-1.5 text-xs font-medium disabled:opacity-50";

  return (
    <div className="flex flex-wrap items-center gap-2">
      <a href={link} target="_blank" rel="noopener" className={button}>
        Open
      </a>
      <button
        type="button"
        className={button}
        onClick={() =>
          navigator.clipboard.writeText(link).then(
            () => setNote("Copied"),
            () => setNote(link)
          )
        }
      >
        Copy link
      </button>
      {canEmail && (
        <button
          type="button"
          disabled={isPending}
          className={button}
          onClick={() =>
            startTransition(async () => {
              const result = await emailPaymentLink(id);
              setNote("error" in result ? (result.error ?? null) : "Email sent");
            })
          }
        >
          {isPending ? "Sending…" : "Email it"}
        </button>
      )}
      <span role="status" className="text-text-secondary text-xs break-all">
        {note}
      </span>
    </div>
  );
}
