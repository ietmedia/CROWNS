-- Vagaro parity — Phase 1: booking-source tracking + status vocabulary widening.
--
-- Additive only. Verified against the live DB before writing: `appointments` is
-- empty, there are no CHECK constraints, no enum types, no triggers, and no RLS
-- policies on these tables. Every statement is idempotent / re-runnable.
--
-- Applied to project joibbgpnjwlkwsytfhna on 2026-09-05 via `apply_migration`.

alter table appointments add column if not exists booking_source text not null default 'online';
alter table appointments add column if not exists recurrence_id uuid;  -- stub for future recurring appointments

-- Widen the status vocabulary to the full workflow set. The column stays plain
-- `text`; see lib/appointments.ts for the canonical list. Legacy 'pending'
-- becomes 'requested'. Guarded + idempotent (0 rows today).
update appointments set status = 'requested' where status = 'pending';
alter table appointments alter column status set default 'requested';
