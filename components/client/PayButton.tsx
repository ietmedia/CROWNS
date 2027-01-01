"use client";

import { useFormStatus } from "react-dom";

export default function PayButton() {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="w-full bg-accent text-accent-foreground rounded-full px-8 py-3.5 font-medium hover:bg-gold-light transition-colors disabled:opacity-50"
    >
      {pending ? "Opening…" : "Pay by card"}
    </button>
  );
}
