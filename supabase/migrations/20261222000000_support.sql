-- Support: questions sent from the help bubble's contact form, and the staff who answer them.
-- Anyone (signed in or not) can send a question through submit_support_request, which rate-limits by address.
-- Only support staff can read every question and reply. A signed-in user can read their own.

create table public.support_staff (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
-- Nobody manages staff through the API. Add a person in the SQL editor:
--   insert into public.support_staff (user_id) select id from auth.users where email = 'you@example.com';
alter table public.support_staff enable row level security;

create or replace function public.is_support_staff()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.support_staff where user_id = auth.uid());
$$;
revoke execute on function public.is_support_staff() from public;
grant execute on function public.is_support_staff() to authenticated;

create table public.support_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete set null,
  name text check (char_length(name) <= 120),
  email text not null check (char_length(email) between 3 and 320 and email like '%_@_%'),
  subject text not null check (char_length(subject) between 1 and 200),
  question text not null check (char_length(question) between 1 and 5000),
  -- Where the person was in the app, and what they asked the assistant first.
  page text check (char_length(page) <= 300),
  transcript jsonb not null default '[]',
  -- Filled by the triage assistant when the question arrives; staff can edit the draft before sending.
  category text check (category in ('import', 'sync', 'account', 'billing', 'bug', 'feature', 'analytics', 'other')),
  priority text check (priority in ('low', 'normal', 'high')),
  ai_draft text,
  status text not null default 'open' check (status in ('open', 'answered', 'closed')),
  reply text,
  replied_at timestamptz,
  replied_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index support_requests_status on public.support_requests (status, created_at desc);
create index support_requests_email on public.support_requests (lower(email), created_at desc);
create index support_requests_user on public.support_requests (user_id);

create trigger support_requests_touch before update on public.support_requests
  for each row execute function public.touch_updated_at();

alter table public.support_requests enable row level security;
create policy "support: staff read all" on public.support_requests for select to authenticated
  using ((select public.is_support_staff()));
create policy "support: read own" on public.support_requests for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "support: staff update" on public.support_requests for update to authenticated
  using ((select public.is_support_staff()))
  with check ((select public.is_support_staff()));

grant select on table public.support_requests to authenticated;
grant update (category, priority, ai_draft, status, reply, replied_at, replied_by) on table public.support_requests to authenticated;

grant usage on schema public to anon;

-- Sends a question. Works signed in or out; at most 5 from one address an hour and 300 in all an hour.
create or replace function public.submit_support_request(
  p_name text,
  p_email text,
  p_subject text,
  p_question text,
  p_page text,
  p_transcript jsonb,
  p_category text,
  p_priority text,
  p_ai_draft text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_email text := lower(trim(p_email));
begin
  if (select count(*) from public.support_requests where lower(email) = v_email and created_at > now() - interval '1 hour') >= 5 then
    raise exception 'too many requests' using errcode = 'P0001';
  end if;
  if (select count(*) from public.support_requests where created_at > now() - interval '1 hour') >= 300 then
    raise exception 'too many requests' using errcode = 'P0001';
  end if;
  insert into public.support_requests (user_id, name, email, subject, question, page, transcript, category, priority, ai_draft)
  values (
    auth.uid(),
    nullif(left(trim(coalesce(p_name, '')), 120), ''),
    v_email,
    left(trim(p_subject), 200),
    left(trim(p_question), 5000),
    left(p_page, 300),
    case when jsonb_typeof(p_transcript) = 'array' and pg_column_size(p_transcript) < 20000 then p_transcript else '[]'::jsonb end,
    case when p_category in ('import', 'sync', 'account', 'billing', 'bug', 'feature', 'analytics', 'other') then p_category end,
    case when p_priority in ('low', 'normal', 'high') then p_priority end,
    left(p_ai_draft, 8000)
  )
  returning id into v_id;
  return v_id;
end;
$$;
revoke execute on function public.submit_support_request(text, text, text, text, text, jsonb, text, text, text) from public;
grant execute on function public.submit_support_request(text, text, text, text, text, jsonb, text, text, text) to anon, authenticated;
