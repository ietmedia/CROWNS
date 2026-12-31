"use client";

import { formatCents, formatMinutes, servicePrice } from "@/lib/utils";
import type { Service } from "@/types";

interface Props {
  service: Service;
  addons: Service[];
  chosenIds: string[];
  onChange: (ids: string[]) => void;
  onContinue: () => void;
  onBack: () => void;
}

/** The extras Ashley suggests with a service, offered right after it's picked. */
export default function StepAddons({ service, addons, chosenIds, onChange, onContinue, onBack }: Props) {
  const chosen = addons.filter((a) => chosenIds.includes(a.id));
  const cents = chosen.reduce((sum, a) => sum + a.price_cents, service.price_cents);
  const minutes = chosen.reduce((sum, a) => sum + a.duration_minutes, service.duration_minutes);

  return (
    <div className="max-w-xl mx-auto">
      <button
        type="button"
        onClick={onBack}
        className="text-text-secondary text-sm hover:text-gold transition-colors mb-8"
      >
        ← Back to services
      </button>

      <div className="text-center mb-8">
        <p className="text-text-muted text-xs uppercase tracking-widest mb-2">{service.name}</p>
        <h2 className="font-display text-4xl text-text-primary mb-3">Add Something Extra?</h2>
        <p className="text-text-secondary text-sm">These go well with your service. They&rsquo;re optional.</p>
      </div>

      <div className="space-y-3 mb-8">
        {addons.map((a) => {
          const checked = chosenIds.includes(a.id);
          return (
            <label
              key={a.id}
              className={`flex items-center gap-4 rounded-xl border px-5 py-4 cursor-pointer transition-colors ${
                checked ? "border-gold bg-gold/10" : "border-border-light bg-surface-card hover:border-border-gold"
              }`}
            >
              <input
                type="checkbox"
                checked={checked}
                onChange={() =>
                  onChange(checked ? chosenIds.filter((id) => id !== a.id) : [...chosenIds, a.id])
                }
                className="w-5 h-5 accent-gold shrink-0"
              />
              <span className="flex-1 min-w-0">
                <span className="block text-text-primary text-sm font-medium">{a.name}</span>
                {a.description && (
                  <span className="block text-text-muted text-xs mt-0.5">{a.description}</span>
                )}
              </span>
              <span className="text-right shrink-0">
                <span className="block text-gold text-sm">+{formatCents(a.price_cents)}</span>
                {a.duration_minutes > 0 && (
                  <span className="block text-text-muted text-xs">{formatMinutes(a.duration_minutes)}</span>
                )}
              </span>
            </label>
          );
        })}
      </div>

      <p className="text-center text-text-secondary text-sm mb-4" aria-live="polite">
        {service.price_cents > 0 ? `${service.price_is_from ? "From " : ""}${formatCents(cents)}` : servicePrice(service)}
        {" · "}
        {formatMinutes(minutes)}
      </p>
      <button
        type="button"
        onClick={onContinue}
        className="w-full bg-accent text-accent-foreground rounded-full py-4 text-sm font-medium hover:bg-gold-light transition-colors"
      >
        {chosen.length > 0 ? "Continue" : "No thanks, continue"}
      </button>
    </div>
  );
}
