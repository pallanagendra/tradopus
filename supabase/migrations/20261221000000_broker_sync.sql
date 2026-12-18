-- Broker auto-sync: a trader connects a broker once, and Tradopus pulls new fills from it.
-- Only free routes: Interactive Brokers' Flex Web Service and SnapTrade's personal API key.
-- Credentials are kept encrypted in Supabase Vault, never in a plain column, and only the owner can read them back.

create extension if not exists supabase_vault with schema vault;

create table public.broker_connections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  provider text not null check (provider in ('ibkr_flex', 'snaptrade')),
  label text not null check (char_length(label) between 1 and 80),
  -- The Tradopus account synced trades go into (created by name, like an import).
  account_name text not null check (char_length(account_name) between 1 and 80),
  -- Settings that aren't secret, such as the IBKR Flex query ID.
  settings jsonb not null default '{}',
  secret_id uuid,
  enabled boolean not null default true,
  last_sync_at timestamptz,
  last_status text check (last_status in ('ok', 'error')),
  last_message text,
  last_added integer,
  created_at timestamptz not null default now()
);

create index broker_connections_user on public.broker_connections (user_id);
alter table public.broker_connections enable row level security;
create policy "own broker connections" on public.broker_connections
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
-- secret_id is set only through set_broker_secret below.
grant select, delete on table public.broker_connections to authenticated;
grant insert (provider, label, account_name, settings, enabled) on table public.broker_connections to authenticated;
grant update (label, account_name, settings, enabled, last_sync_at, last_status, last_message, last_added) on table public.broker_connections to authenticated;

-- Every fill a connection has seen, so round trips can be rebuilt the same way as the sync window moves.
create table public.broker_fills (
  connection_id uuid not null references public.broker_connections (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  exec_id text not null,
  account text,
  symbol text not null,
  side text not null check (side in ('buy', 'sell')),
  qty numeric not null check (qty > 0),
  price numeric not null,
  time text not null,
  fees numeric not null default 0,
  primary key (connection_id, exec_id)
);

create index broker_fills_user on public.broker_fills (user_id);
alter table public.broker_fills enable row level security;
create policy "own broker fills" on public.broker_fills
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.broker_connections c where c.id = connection_id and c.user_id = (select auth.uid()))
  );
grant select, insert, update, delete on table public.broker_fills to authenticated;

-- Stores (or replaces) a connection's credentials in Vault. Only the connection's owner can call it.
create or replace function public.set_broker_secret(p_connection uuid, p_secret text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_secret uuid;
begin
  if p_secret is null or char_length(p_secret) = 0 or char_length(p_secret) > 4000 then
    raise exception 'invalid secret';
  end if;
  select secret_id into v_secret from public.broker_connections
    where id = p_connection and user_id = auth.uid();
  if not found then
    raise exception 'connection not found';
  end if;
  if v_secret is null then
    v_secret := vault.create_secret(p_secret, 'broker:' || p_connection::text, 'Tradopus broker connection credentials');
    update public.broker_connections set secret_id = v_secret where id = p_connection;
  elsif exists (select 1 from vault.secrets where id = v_secret and name = 'broker:' || p_connection::text) then
    perform vault.update_secret(v_secret, p_secret);
  else
    raise exception 'connection secret mismatch';
  end if;
end;
$$;

-- Reads a connection's credentials back, for the owner's own sync.
create or replace function public.get_broker_secret(p_connection uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_out text;
begin
  select s.decrypted_secret into v_out
    from public.broker_connections c
    join vault.decrypted_secrets s on s.id = c.secret_id
    -- The name ties the secret to this connection, so a secret_id pointed elsewhere reads nothing.
    where c.id = p_connection and c.user_id = auth.uid() and s.name = 'broker:' || c.id::text;
  return v_out;
end;
$$;

-- Removes the Vault entry when a connection is deleted.
create or replace function public.drop_broker_secret()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.secret_id is not null then
    delete from vault.secrets where id = old.secret_id and name = 'broker:' || old.id::text;
  end if;
  return old;
end;
$$;

create trigger broker_connections_drop_secret
  after delete on public.broker_connections
  for each row execute function public.drop_broker_secret();

revoke all on function public.set_broker_secret(uuid, text) from public, anon;
revoke all on function public.get_broker_secret(uuid) from public, anon;
revoke all on function public.drop_broker_secret() from public, anon, authenticated;
grant execute on function public.set_broker_secret(uuid, text) to authenticated;
grant execute on function public.get_broker_secret(uuid) to authenticated;
