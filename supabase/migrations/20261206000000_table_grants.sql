-- Give signed-in users table access through the Data API.
-- New Supabase projects no longer grant the API roles access to tables in public automatically,
-- so without this every query fails with "permission denied for table ...".
-- Row level security still decides which rows each user can see or change (only their own).
-- Signed-out visitors (anon) get no table access at all.

grant usage on schema public to authenticated;

grant select, insert, update, delete on table
  public.accounts,
  public.trades,
  public.playbooks,
  public.profiles
to authenticated;

-- Make sure RLS is on for every app table (it already is; this guards against a table slipping through).
alter table public.accounts enable row level security;
alter table public.trades enable row level security;
alter table public.playbooks enable row level security;
alter table public.profiles enable row level security;

-- Profiles are created by the sign-up trigger and removed with the user, never deleted from the app.
revoke delete on table public.profiles from authenticated;
