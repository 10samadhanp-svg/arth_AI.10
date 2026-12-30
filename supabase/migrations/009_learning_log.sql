-- Additive Stage: Learning Log table for automatic quiz & studied-topic tracking.
-- Do NOT edit 001_init.sql. Paste and run this in Supabase SQL Editor.

create table if not exists public.learning_log (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  document_id uuid references public.documents (id) on delete set null,
  event_type text not null check (event_type in ('quiz', 'studied')),
  topic text not null,
  source text not null default 'app',
  source_id uuid,
  score integer,
  total integer,
  occurred_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create index if not exists learning_log_user_occurred_idx
  on public.learning_log (user_id, occurred_at desc);

alter table public.learning_log enable row level security;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'learning_log' and policyname = 'learning_log_owner_select'
  ) then
    create policy "learning_log_owner_select" on public.learning_log
      for select to authenticated
      using (user_id = auth.uid());
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'learning_log' and policyname = 'learning_log_owner_insert'
  ) then
    create policy "learning_log_owner_insert" on public.learning_log
      for insert to authenticated
      with check (user_id = auth.uid());
  end if;
end $$;

grant select, insert, delete on public.learning_log to authenticated;
grant select, insert, update, delete on public.learning_log to service_role;
