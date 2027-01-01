"use client";

import { useState, useTransition } from "react";
import { motion } from "framer-motion";
import { createBooking, createCheckoutSession } from "@/actions/booking";
import { formatCents, formatDateTime, formatMinutes, servicePrice } from "@/lib/utils";
import type { Service, Staff } from "@/types";

interface Props {
  service: Service;
  addons: Service[]; // the extras already chosen
  staff: Staff | null;
  staffIdChoice: string;
  startTime: string;
  savedPhone: string;
  onBack: () => void;
}

export default function Step4Confirm({
  service,
  addons,
  staff,
  staffIdChoice,
  startTime,
  savedPhone,
  onBack,
}: Props) {
  const [intakeNotes, setIntakeNotes] = useState("");
  const [phone, setPhone] = useState(savedPhone);
  const [error, setError] = useState("");
  const [isPending, startTransition] = useTransition();

  const addonTotalCents = addons.reduce((sum, a) => sum + a.price_cents, 0);
  const minutes = addons.reduce((sum, a) => sum + a.duration_minutes, service.duration_minutes);

  // Approval-required services can't take money up front — Ashley confirms first.
  const requiresDeposit = service.deposit_cents > 0 && !service.requires_approval;
  const priceText = servicePrice(service);
  const staffDisplay = staff ? staff.name : "Any available stylist";

  function handleSubmit() {
    setError("");
    const input = {
      serviceId: service.id,
      staffId: staffIdChoice === "any" ? null : staffIdChoice,
      startTime,
      intakeNotes,
      phone,
      addonServiceIds: addons.map((a) => a.id),
    };

    startTransition(async () => {
      const action = requiresDeposit ? createCheckoutSession : createBooking;
      const result = await action(input);
      if (result?.error) setError(result.error);
    });
  }

  return (
    <div className="max-w-xl mx-auto">
      <button
        onClick={onBack}
        className="flex items-center gap-2 text-text-secondary text-sm hover:text-gold transition-colors mb-8"
      >
        ← Back to time selection
      </button>

      <div className="text-center mb-10">
        <h2 className="font-display text-4xl text-text-primary mb-3">
          Confirm Your Booking
        </h2>
        <p className="text-text-secondary text-sm">
          Review your appointment details below.
        </p>
      </div>

      {/* Summary card */}
      <div className="glass-gold rounded-2xl p-6 mb-6">
        <div className="space-y-4">
          <Row label="Service" value={service.name} />
          <Row
            label="Duration"
            value={formatMinutes(minutes)}
          />
          <Row label="Stylist" value={staffDisplay} />
          <Row label="Date & Time" value={formatDateTime(startTime)} />

          <div className="border-t border-border-light pt-4 space-y-2">
            <Row label="Service Price" value={priceText} />
            {addons.map((a) => (
              <Row key={a.id} label={a.name} value={`+${formatCents(a.price_cents)}`} />
            ))}
            {requiresDeposit ? (
              <Row
                label="Deposit Due Now"
                value={formatCents(service.deposit_cents)}
                highlight
              />
            ) : (
              <Row
                label="Due at Appointment"
                value={
                  service.price_cents > 0
                    ? servicePrice({ ...service, price_cents: service.price_cents + addonTotalCents })
                    : priceText
                }
                highlight
              />
            )}
            {requiresDeposit && (
              <p className="text-text-muted text-xs">
                Remaining{" "}
                {formatCents(
                  service.price_cents - service.deposit_cents + addonTotalCents
                )}{" "}
                due at your appointment.
              </p>
            )}
            {service.requires_approval && (
              <p className="text-text-muted text-xs">
                This service needs the salon’s approval — you’ll get a confirmation once it’s accepted.
              </p>
            )}
          </div>
        </div>
      </div>

      <div className="mb-6">
        <label htmlFor="booking-phone" className="text-text-secondary text-sm font-medium block mb-1.5">
          Phone number
        </label>
        <input
          id="booking-phone"
          type="tel"
          autoComplete="tel"
          required
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          placeholder="(770) 555-0100"
          className="w-full bg-surface-card border border-border-light rounded-lg px-4 py-3 text-text-primary text-sm placeholder:text-text-muted/60 focus:outline-none focus:ring-1 focus:ring-gold focus:border-gold"
        />
      </div>

      {/* Intake notes */}
      <div className="mb-6">
        <label className="text-text-secondary text-sm font-medium block mb-1.5">
          Notes for your stylist{" "}
          <span className="text-text-muted font-normal">(optional)</span>
        </label>
        <textarea
          value={intakeNotes}
          onChange={(e) => setIntakeNotes(e.target.value)}
          placeholder="Allergies, preferences, what you're looking to achieve…"
          rows={3}
          maxLength={500}
          className="w-full bg-surface-card border border-border-light rounded-lg px-4 py-3 text-text-primary text-sm placeholder:text-text-muted/60 focus:outline-none focus:ring-1 focus:ring-gold focus:border-gold resize-none"
        />
      </div>

      {error && (
        <p className="text-error text-xs text-center mb-4">{error}</p>
      )}

      {/* CTA */}
      <motion.button
        whileHover={{ scale: 1.02 }}
        whileTap={{ scale: 0.98 }}
        onClick={handleSubmit}
        disabled={isPending}
        className="w-full bg-accent text-accent-foreground rounded-full py-4 text-sm font-medium hover:bg-gold-light hover:glow-gold transition-all duration-300 disabled:opacity-60"
      >
        {isPending
          ? requiresDeposit
            ? "Redirecting to payment…"
            : "Booking…"
          : requiresDeposit
          ? `Pay Deposit ${formatCents(service.deposit_cents)} & Book`
          : "Book Appointment"}
      </motion.button>

      <p className="text-text-muted text-xs text-center mt-4">
        By booking you agree to our cancellation policy.
        {requiresDeposit && " Cancellations within 24 hours may forfeit your deposit."}
      </p>
    </div>
  );
}

function Row({
  label,
  value,
  highlight = false,
}: {
  label: string;
  value: string;
  highlight?: boolean;
}) {
  return (
    <div className="flex items-start justify-between gap-6">
      <span className="text-text-secondary text-sm">{label}</span>
      <span
        className={`text-sm font-medium text-right ${
          highlight ? "text-gold" : "text-text-primary"
        }`}
      >
        {value}
      </span>
    </div>
  );
}
