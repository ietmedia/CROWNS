-- Vagaro parity — Phase 3: service customization.
--
-- Additive only. `services` had 8 rows, no CHECK constraints, no triggers, no
-- RLS policies. Every statement is idempotent / re-runnable.
--
-- Applied to project joibbgpnjwlkwsytfhna on 2026-09-05 via `apply_migration`.

alter table services add column if not exists online_booking_enabled boolean not null default true;
alter table services add column if not exists requires_approval       boolean not null default false;
alter table services add column if not exists buffer_before_minutes   integer not null default 0;
alter table services add column if not exists buffer_after_minutes    integer not null default 0;
alter table services add column if not exists processing_time_minutes integer not null default 0;
alter table services add column if not exists finishing_time_minutes  integer not null default 0;
alter table services add column if not exists requires_intake         boolean not null default false;
alter table services add column if not exists is_addon                boolean not null default false;

-- Which add-on services may be attached to a given main service.
create table if not exists service_addons (
  service_id       uuid not null references services(id) on delete cascade,
  addon_service_id uuid not null references services(id) on delete cascade,
  primary key (service_id, addon_service_id)
);

-- Add-ons actually chosen on a booking.
create table if not exists appointment_addons (
  appointment_id uuid not null references appointments(id) on delete cascade,
  service_id     uuid not null references services(id) on delete restrict,
  primary key (appointment_id, service_id)
);

alter table service_addons     enable row level security;
alter table appointment_addons enable row level security;

-- Existing services stay visible online exactly as they were.
update services set online_booking_enabled = is_active where online_booking_enabled is null;
