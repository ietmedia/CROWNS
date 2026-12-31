-- Corrective follow-up to 0002.
--
-- A table whose primary key is exactly two FK columns is auto-detected by
-- PostgREST as an M2M junction. `appointment_addons` (appointment_id, service_id)
-- therefore created a second, implicit `appointments <-> services` relationship,
-- and every `appointments … select(services(...))` embed started failing with
-- "Could not embed because more than one relationship was found". Same risk for
-- `service_addons` (services <-> services).
--
-- Fix: rebuild both with a surrogate `id` primary key plus a UNIQUE constraint on
-- the pair. The link still can't duplicate, but PostgREST no longer infers a
-- hidden relationship. Both tables are empty, so drop/recreate is safe.
--
-- Applied to project joibbgpnjwlkwsytfhna on 2026-09-05 via `apply_migration`.

drop table if exists appointment_addons;
drop table if exists service_addons;

create table service_addons (
  id               uuid primary key default gen_random_uuid(),
  service_id       uuid not null references services(id) on delete cascade,
  addon_service_id uuid not null references services(id) on delete cascade,
  unique (service_id, addon_service_id)
);

create table appointment_addons (
  id             uuid primary key default gen_random_uuid(),
  appointment_id uuid not null references appointments(id) on delete cascade,
  service_id     uuid not null references services(id) on delete restrict,
  unique (appointment_id, service_id)
);

alter table service_addons     enable row level security;
alter table appointment_addons enable row level security;
