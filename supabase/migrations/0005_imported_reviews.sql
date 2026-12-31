-- Review history brought over from Vagaro. Kept apart from `reviews`, which
-- requires an appointment in this app. Applied to the live project 2026-12-31.
create table if not exists public.imported_reviews (
  id            uuid primary key default gen_random_uuid(),
  source        text not null default 'vagaro',
  position      int  not null,               -- order in the source, newest first
  reviewer_name text not null,
  client_id     text references public.clients(id) on delete set null,
  subject       text,
  rating        int  not null check (rating between 1 and 5),
  punctuality   int,
  value         int,
  service       int,
  comment       text,
  is_verified   boolean not null default false,
  is_public     boolean not null default true,
  reviewed_on   date not null,
  created_at    timestamptz not null default now(),
  unique (source, position)
);
alter table public.imported_reviews enable row level security;
