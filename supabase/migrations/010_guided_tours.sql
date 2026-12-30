-- Additive migration: per-user guided tour completion tracking.
-- Do NOT edit 001_init.sql. Paste and run this in Supabase SQL Editor.

create table if not exists public.tour_progress (
  user_id uuid not null references auth.users (id) on delete cascade,
  tour_key text not null,
  completed_at timestamptz not null default now(),
  primary key (user_id, tour_key)
);

alter table public.tour_progress enable row level security;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'tour_progress' and policyname = 'tour_progress_owner_select'
  ) then
    create policy "tour_progress_owner_select" on public.tour_progress
      for select to authenticated
      using (user_id = auth.uid());
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'tour_progress' and policyname = 'tour_progress_owner_insert'
  ) then
    create policy "tour_progress_owner_insert" on public.tour_progress
      for insert to authenticated
      with check (user_id = auth.uid());
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'tour_progress' and policyname = 'tour_progress_owner_update'
  ) then
    create policy "tour_progress_owner_update" on public.tour_progress
      for update to authenticated
      using (user_id = auth.uid())
      with check (user_id = auth.uid());
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'tour_progress' and policyname = 'tour_progress_owner_delete'
  ) then
    create policy "tour_progress_owner_delete" on public.tour_progress
      for delete to authenticated
      using (user_id = auth.uid());
  end if;
end $$;

grant select, insert, update, delete on public.tour_progress to authenticated;
grant select, insert, update, delete on public.tour_progress to service_role;
