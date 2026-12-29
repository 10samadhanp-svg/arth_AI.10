-- Stage 15A: Optional table to persist analyzed public YouTube video lessons per user.
-- App works gracefully without crashing if this migration has not been run yet.
-- Run manually in Supabase Dashboard -> SQL Editor.

create table if not exists public.video_lessons (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  video_id text not null,
  canonical_url text not null,
  title text not null,
  language text not null default 'en',
  sections jsonb not null default '[]'::jsonb,
  key_points jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  unique (user_id, video_id, language)
);

alter table public.video_lessons enable row level security;

create policy "Users can view their own video lessons"
  on public.video_lessons for select
  using (auth.uid() = user_id);

create policy "Users can insert their own video lessons"
  on public.video_lessons for insert
  with check (auth.uid() = user_id);

create policy "Users can delete their own video lessons"
  on public.video_lessons for delete
  using (auth.uid() = user_id);
