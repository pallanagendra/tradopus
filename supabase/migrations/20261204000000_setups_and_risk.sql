-- Phase 2: playbooks (setups with rules), per-trade risk, and the trader's own risk rules per account.

create table public.playbooks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null,
  description text,
  rules text[] not null default '{}',
  created_at timestamptz not null default now(),
  unique (user_id, name)
);

alter table public.playbooks enable row level security;
create policy "own playbooks" on public.playbooks
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

alter table public.trades
  add column stop_price numeric,
  add column planned_risk numeric check (planned_risk is null or planned_risk > 0),
  add column rules_followed text[] not null default '{}';

-- The trader's own risk rules per account.
alter table public.accounts
  add column daily_loss_limit numeric check (daily_loss_limit is null or daily_loss_limit > 0),
  add column max_risk_per_trade numeric check (max_risk_per_trade is null or max_risk_per_trade > 0),
  add column max_contracts numeric check (max_contracts is null or max_contracts > 0);
