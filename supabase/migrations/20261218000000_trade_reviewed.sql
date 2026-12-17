-- Trade view: a trade can be marked as reviewed. Null means not reviewed yet.

alter table public.trades add column reviewed_at timestamptz;
