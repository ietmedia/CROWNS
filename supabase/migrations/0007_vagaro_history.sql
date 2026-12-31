-- Price charged for a visit. Null = use the service's current price.
alter table public.appointments add column if not exists price_cents integer;

-- Everything exactly as Vagaro returned it, so nothing is lost when the account closes.
create table if not exists public.vagaro_archive (
  kind        text not null,   -- appointment | personal_task | customer | note | package | service | ...
  ref         text not null,   -- Vagaro's id
  data        jsonb not null,
  imported_at timestamptz not null default now(),
  primary key (kind, ref)
);
alter table public.vagaro_archive enable row level security;

-- The archive was turned into real rows on 2026-12-31 (run in the SQL editor, not
-- kept here because this repo is public): 552 appointments and 168 blocked_time rows,
-- with ids md5('vagaro:' || archive ref) so a rerun can't duplicate them.
-- View public.vagaro_client_map links each Vagaro customer to a `clients` row.
