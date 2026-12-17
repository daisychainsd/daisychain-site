-- Cart reminders + marketing opt-out. Run in the Supabase SQL editor BEFORE deploying.
begin;

alter table public.profiles
  add column if not exists marketing_opt_out_at timestamptz,
  add column if not exists unsubscribe_token uuid not null default gen_random_uuid();
create unique index if not exists profiles_unsubscribe_token on public.profiles(unsubscribe_token);

-- One "cart" row per signed-in shopper, plus a "pass" row if they started buying
-- the Unlimited Pass (items stays empty for those). The row stays after both reminders so that
-- reopening the site with the same cart does not start the clock again.
create table if not exists public.saved_carts (
  user_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null default 'cart' check (kind in ('cart', 'pass')),
  items jsonb not null,
  updated_at timestamptz not null default now(),
  reminded_4h_at timestamptz,
  reminded_48h_at timestamptz,
  primary key (user_id, kind)
);
create index if not exists saved_carts_updated_at on public.saved_carts(updated_at);
alter table public.saved_carts enable row level security;
revoke all on public.saved_carts from anon, authenticated;
grant all on public.saved_carts to service_role;

commit;
