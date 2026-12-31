-- Vagaro parity — per-stylist working hours + blocked time on the calendar.
--
-- Additive only. staff had 2 rows, no CHECK constraints, no triggers.
-- Applied to project joibbgpnjwlkwsytfhna on 2026-09-05 via `apply_migration`.

-- Weekly schedule per stylist, keyed by JS weekday "0".."6" (0 = Sunday).
-- Value: array of ["HH:MM","HH:MM"] ranges. Missing key while the object is
-- non-empty = off that day. {} (default) = works salon hours every day, so the
-- two existing stylists keep working with no configuration.
alter table staff add column if not exists working_hours jsonb not null default '{}'::jsonb;

-- Blocked time / personal tasks. staff_id null = whole salon (holiday/closure).
create table if not exists blocked_time (
  id         uuid primary key default gen_random_uuid(),
  staff_id   uuid references staff(id) on delete cascade,
  start_time timestamptz not null,
  end_time   timestamptz not null,
  reason     text,
  created_at timestamptz not null default now()
);
create index if not exists blocked_time_start_idx on blocked_time (start_time);
alter table blocked_time enable row level security;
