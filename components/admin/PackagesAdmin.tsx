"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { type ShopProduct, createShopProduct, updateShopProduct } from "@/actions/shop";

type Draft = { id: string | null; name: string; description: string; price: string };

const money = (cents: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(cents / 100);

const field =
  "w-full bg-surface border border-border-light rounded-lg px-3 py-2 text-text-primary text-sm focus:outline-none focus:ring-1 focus:ring-gold";

/** Ashley's packages with their prices. Customers never see this list. */
export default function PackagesAdmin({ packages }: { packages: ShopProduct[] }) {
  const [draft, setDraft] = useState<Draft | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function save() {
    if (!draft) return;
    const input = {
      name: draft.name,
      description: draft.description,
      price_cents: Math.round(parseFloat(draft.price || "0") * 100),
      category: "package",
      stripe_price_id: packages.find((p) => p.id === draft.id)?.stripe_price_id ?? "",
      inventory: -1,
    };
    startTransition(async () => {
      const result = draft.id
        ? await updateShopProduct(draft.id, input)
        : await createShopProduct(input);
      setError(result.error ?? null);
      if (!result.error) setDraft(null);
    });
  }

  const form = draft && (
    <div className="grid sm:grid-cols-[1fr_140px] gap-3 p-4">
      <label className="text-text-muted text-xs">
        Package name
        <input className={field} value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
      </label>
      <label className="text-text-muted text-xs">
        Price ($)
        <input
          className={field}
          type="number"
          min={0}
          step={0.01}
          value={draft.price}
          onChange={(e) => setDraft({ ...draft, price: e.target.value })}
        />
      </label>
      <label className="text-text-muted text-xs sm:col-span-2">
        What&rsquo;s included
        <textarea
          className={field}
          rows={3}
          value={draft.description}
          onChange={(e) => setDraft({ ...draft, description: e.target.value })}
        />
      </label>
      {error && <p className="text-error text-xs sm:col-span-2">{error}</p>}
      <div className="flex gap-4 sm:col-span-2">
        <button
          type="button"
          onClick={save}
          disabled={isPending || !draft.name.trim()}
          className="bg-accent text-accent-foreground rounded-lg px-4 py-2 text-sm font-medium disabled:opacity-50"
        >
          {isPending ? "Saving…" : "Save"}
        </button>
        <button type="button" onClick={() => setDraft(null)} className="text-text-muted text-sm">
          Cancel
        </button>
      </div>
    </div>
  );

  return (
    <section className="mb-10">
      <div className="flex items-center justify-between gap-4 mb-3">
        <div>
          <h2 className="font-display text-2xl text-text-primary">Packages</h2>
          <p className="text-text-muted text-sm">Only you can see these prices.</p>
        </div>
        <button
          type="button"
          onClick={() => {
            setError(null);
            setDraft({ id: null, name: "", description: "", price: "" });
          }}
          className="shrink-0 bg-accent text-accent-foreground rounded-full px-5 py-2.5 text-sm font-medium"
        >
          + Add Package
        </button>
      </div>
      <div className="glass rounded-xl divide-y divide-border">
        {draft && !draft.id && form}
        {packages.length === 0 && !draft && (
          <p className="text-text-muted text-sm text-center py-8">No packages yet.</p>
        )}
        {packages.map((p) =>
          draft?.id === p.id ? (
            <div key={p.id}>{form}</div>
          ) : (
            <div key={p.id} className="flex items-start gap-4 px-4 py-3">
              <div className="flex-1 min-w-0">
                <p className="text-text-primary text-sm font-medium">{p.name}</p>
                {p.description && <p className="text-text-muted text-xs mt-0.5">{p.description}</p>}
              </div>
              <p className="text-gold text-sm font-medium">{money(p.price_cents)}</p>
              <Link href={`/admin/checkout?kind=package&item=${p.id}`} className="text-gold text-xs font-medium py-0.5">
                Charge
              </Link>
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setDraft({
                    id: p.id,
                    name: p.name,
                    description: p.description ?? "",
                    price: (p.price_cents / 100).toFixed(2),
                  });
                }}
                className="text-text-secondary text-xs hover:text-text-primary py-0.5"
              >
                Edit
              </button>
            </div>
          )
        )}
      </div>
    </section>
  );
}
