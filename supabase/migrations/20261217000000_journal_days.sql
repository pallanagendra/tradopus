-- Daily journal: one note per user per trading day (the day a trade closed, by the platform's wall-clock time).

create table public.journal_days (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  day date not null,
  notes text not null default '' check (char_length(notes) <= 20000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, day)
);

create trigger journal_days_touch before update on public.journal_days
  for each row execute function public.touch_updated_at();

alter table public.journal_days enable row level security;

create policy "own journal days" on public.journal_days
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

grant select, insert, update, delete on table public.journal_days to authenticated;
