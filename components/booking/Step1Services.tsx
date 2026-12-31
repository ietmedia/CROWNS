"use client";

import { useMemo, useState } from "react";
import { groupServices } from "@/lib/service-groups";
import { formatMinutes, servicePrice } from "@/lib/utils";
import type { Service } from "@/types";

interface Props {
  services: Service[]; // in menu order
  openCategory: string | null;
  onOpenCategory: (category: string | null) => void;
  loadingId: string | null;
  onSelect: (service: Service) => void;
}

export default function Step1Services({
  services,
  openCategory,
  onOpenCategory,
  loadingId,
  onSelect,
}: Props) {
  const [search, setSearch] = useState("");
  const term = search.trim().toLowerCase();

  const groups = useMemo(() => {
    const all = groupServices(services);
    if (!term) return all;
    return all
      .map((g) =>
        g.label.toLowerCase().includes(term)
          ? g
          : {
              ...g,
              services: g.services.filter((s) =>
                `${s.name} ${s.description ?? ""}`.toLowerCase().includes(term)
              ),
            }
      )
      .filter((g) => g.services.length > 0);
  }, [services, term]);

  return (
    <div>
      <div className="text-center mb-8">
        <h2 className="font-display text-4xl text-text-primary mb-3">Choose Your Service</h2>
        <p className="text-text-secondary text-sm max-w-md mx-auto">
          Pick a category to see what&rsquo;s inside.
        </p>
      </div>

      <input
        type="search"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Search services"
        aria-label="Search services"
        className="w-full mb-5 bg-surface-card border border-border-light rounded-xl px-4 py-3 text-text-primary text-base sm:text-sm placeholder:text-text-muted focus:outline-none focus:ring-1 focus:ring-gold"
      />

      {groups.length === 0 && (
        <p className="text-center py-16 text-text-muted text-sm">
          {term ? `Nothing matches “${search.trim()}”.` : "No services are open for booking right now."}
        </p>
      )}

      <div className="space-y-3">
        {groups.map((g) => {
          // Searching opens every match.
          const isOpen = Boolean(term) || openCategory === g.category;
          return (
            <section key={g.category} className="glass rounded-2xl overflow-hidden">
              <h3>
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => onOpenCategory(isOpen ? null : g.category)}
                  className="w-full flex items-center justify-between gap-4 px-5 py-4 text-left hover:bg-surface-elevated transition-colors"
                >
                  <span className="font-display text-xl text-text-primary">{g.label}</span>
                  <span className="flex items-center gap-3 shrink-0 text-text-muted text-xs">
                    {g.services.length} {g.services.length === 1 ? "service" : "services"}
                    <span
                      aria-hidden
                      className={`text-gold text-lg leading-none transition-transform ${isOpen ? "rotate-90" : ""}`}
                    >
                      ›
                    </span>
                  </span>
                </button>
              </h3>
              {isOpen && (
                <ul className="border-t border-border-light divide-y divide-border-light">
                  {g.services.map((s) => (
                    <li key={s.id} className="flex items-center gap-4 px-5 py-4">
                      {s.image_urls?.[0] && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={s.image_urls[0]} alt="" className="w-16 h-16 rounded-lg object-cover shrink-0" />
                      )}
                      <div className="flex-1 min-w-0">
                        <p className="text-text-primary font-medium">{s.name}</p>
                        <p className="text-sm mt-0.5">
                          <span className="text-gold">{servicePrice(s)}</span>
                          <span className="text-text-muted"> · {formatMinutes(s.duration_minutes)}</span>
                        </p>
                        {s.deposit_cents > 0 && !s.requires_approval && (
                          <p className="text-text-muted text-xs mt-0.5">
                            ${s.deposit_cents / 100} deposit
                          </p>
                        )}
                        {s.description && (
                          <p className="text-text-secondary text-xs leading-relaxed mt-1.5">{s.description}</p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => onSelect(s)}
                        disabled={loadingId !== null}
                        aria-label={`Book ${s.name}`}
                        className="shrink-0 bg-accent text-accent-foreground text-sm font-medium px-5 py-2.5 rounded-full hover:bg-gold-light transition-colors disabled:opacity-60"
                      >
                        {loadingId === s.id ? "…" : "Book"}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}
