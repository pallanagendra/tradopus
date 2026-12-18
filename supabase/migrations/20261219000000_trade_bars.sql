-- Trade chart: the price bars shown around a trade. Saved the first time a trade's chart loads from the free
-- market data feed (which drops 1-minute bars after about 30 days), or uploaded by the trader from their platform.

create table public.trade_bars (
  trade_id uuid primary key references public.trades (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  source text not null check (source in ('yahoo', 'upload')),
  feed_symbol text,
  step integer not null check (step > 0),
  bars jsonb not null,
  created_at timestamptz not null default now()
);

create index trade_bars_user on public.trade_bars (user_id);

alter table public.trade_bars enable row level security;

create policy "own trade bars" on public.trade_bars
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.trades t where t.id = trade_id and t.user_id = (select auth.uid()))
  );

grant select, insert, update, delete on table public.trade_bars to authenticated;
