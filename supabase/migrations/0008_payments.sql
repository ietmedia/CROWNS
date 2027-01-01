-- Payments taken from Admin > Checkout: packages, memberships, gift cards, anything else.
-- Safe to run twice. Adds only; nothing existing is changed or removed.
create table if not exists payments (
  id                       uuid primary key default gen_random_uuid(),
  client_id                text references clients(id) on delete set null,
  customer_name            text not null default '',
  customer_email           text not null default '',
  kind                     text not null check (kind in ('package','membership','gift_card','other')),
  description              text not null,
  amount_cents             integer not null check (amount_cents >= 0),
  refunded_cents           integer not null default 0,
  billing_interval         text check (billing_interval in ('monthly','quarterly')),
  membership_id            uuid references memberships(id) on delete set null,
  recipient_email          text,
  message                  text,
  method                   text not null check (method in ('card','cash','other','free')),
  status                   text not null default 'pending' check (status in ('pending','paid','cancelled','refunded')),
  stripe_session_id        text,
  stripe_payment_intent_id text,
  stripe_invoice_id        text unique,          -- one row per invoice, so retries can't double up
  stripe_subscription_id   text,
  paid_at                  timestamptz,
  created_at               timestamptz not null default now()
);
create index if not exists payments_created_idx on payments (created_at desc);
create index if not exists payments_client_idx on payments (client_id);
create index if not exists payments_intent_idx on payments (stripe_payment_intent_id);
alter table payments enable row level security;

-- The price and name Ashley agreed with this client, which may match no saved plan.
alter table client_memberships alter column membership_id drop not null;
alter table client_memberships add column if not exists plan_name text;
alter table client_memberships add column if not exists price_cents integer;
alter table client_memberships add column if not exists billing_interval text;
-- One membership / gift card per payment, even when Stripe repeats itself.
alter table client_memberships add column if not exists payment_id uuid unique references payments(id) on delete set null;
create index if not exists client_memberships_subscription_idx on client_memberships (stripe_subscription_id);
alter table gift_cards add column if not exists payment_id uuid unique references payments(id) on delete set null;
