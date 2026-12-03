-- Tradopus initial schema: trading accounts and trades, each owned by one user and protected by row level security.

create table public.accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null,
  broker text,
  created_at timestamptz not null default now(),
  unique (user_id, name)
);

create table public.trades (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  account_id uuid references public.accounts (id) on delete set null,
  symbol text not null,
  side text not null check (side in ('long', 'short')),
  qty numeric not null check (qty > 0),
  entry_price numeric,
  exit_price numeric,
  -- Wall-clock times as the platform exported them.
  opened_at timestamp not null,
  closed_at timestamp not null,
  fees numeric not null default 0,
  pnl numeric not null, -- net of fees
  setup text,
  tags text[] not null default '{}',
  mistakes text[] not null default '{}',
  notes text,
  grade text check (grade in ('A', 'B', 'C', 'D')),
  source text,
  import_key text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, import_key)
);

create index trades_user_closed_idx on public.trades (user_id, closed_at desc);
create index trades_user_account_idx on public.trades (user_id, account_id);

create or replace function public.touch_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

create trigger trades_touch before update on public.trades
for each row execute function public.touch_updated_at();

alter table public.accounts enable row level security;
alter table public.trades enable row level security;

create policy "own accounts" on public.accounts
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "own trades" on public.trades
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
