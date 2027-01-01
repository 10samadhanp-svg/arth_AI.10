-- Stage 1 additive migration: independent audio/difficulty preferences,
-- workspace resume columns, narration segments, audio bookmarks,
-- Quick Notes metadata on study_bundles, and extended learning_log event types.
--
-- Safe & additive: deletes NO data and keeps RLS enabled on every table.
-- Review carefully and run manually in Supabase Dashboard -> SQL Editor.

-- 1. Independent spoken audio language, explanation difficulty, and playback speed
alter table public.profiles
  add column if not exists spoken_language text not null default 'en';

alter table public.profiles
  drop constraint if exists profiles_spoken_language_check;
alter table public.profiles
  add constraint profiles_spoken_language_check
  check (spoken_language in ('en', 'mr', 'hi', 'gu', 'kn'));

alter table public.profiles
  add column if not exists explanation_level text not null default 'simple';

alter table public.profiles
  drop constraint if exists profiles_explanation_level_check;
alter table public.profiles
  add constraint profiles_explanation_level_check
  check (explanation_level in ('simple', 'standard', 'technical'));

alter table public.profiles
  add column if not exists playback_rate numeric(3, 2) not null default 1.00;

alter table public.profiles
  drop constraint if exists profiles_playback_rate_check;
alter table public.profiles
  add constraint profiles_playback_rate_check
  check (playback_rate in (0.75, 1.00, 1.25, 1.50, 1.75, 2.00));

-- 2. Learning workspace resume state & classification on existing documents table
alter table public.documents
  add column if not exists last_page_number integer;

alter table public.documents
  add column if not exists last_segment_id uuid;

alter table public.documents
  add column if not exists last_audio_position double precision;

alter table public.documents
  add column if not exists doc_classification text;

alter table public.documents
  drop constraint if exists documents_doc_classification_check;
alter table public.documents
  add constraint documents_doc_classification_check
  check (
    doc_classification is null
    or doc_classification in (
      'textbook',
      'notes',
      'syllabus',
      'assignment',
      'question_paper',
      'diagram',
      'schedule',
      'video',
      'other'
    )
  );

alter table public.documents
  add column if not exists teaching_board jsonb;

-- 3. Narration segments (stable IDs + honest timing metadata for audio-visual sync)
create table if not exists public.narration_segments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  document_id uuid references public.documents(id) on delete cascade,
  target_type text not null
    check (target_type in ('lesson', 'explanation', 'message', 'diagram', 'quiz', 'lab')),
  target_id text not null,
  language text not null default 'en'
    check (language in ('en', 'mr', 'hi', 'gu', 'kn')),
  level text not null default 'simple'
    check (level in ('simple', 'standard', 'technical')),
  sequence_index integer not null default 0,
  text text not null,
  source_page integer,
  diagram_component_ids jsonb not null default '[]'::jsonb,
  audio_path text,
  duration_ms integer,
  timing_mode text not null default 'estimated'
    check (timing_mode in ('provider', 'estimated')),
  timing_spans jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists narration_segments_user_target_idx
  on public.narration_segments (user_id, target_type, target_id, language, sequence_index);

alter table public.narration_segments enable row level security;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'narration_segments' and policyname = 'narration_segments_owner_select'
  ) then
    create policy "narration_segments_owner_select" on public.narration_segments
      for select to authenticated
      using (user_id = auth.uid());
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'narration_segments' and policyname = 'narration_segments_owner_insert'
  ) then
    create policy "narration_segments_owner_insert" on public.narration_segments
      for insert to authenticated
      with check (user_id = auth.uid());
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'narration_segments' and policyname = 'narration_segments_owner_update'
  ) then
    create policy "narration_segments_owner_update" on public.narration_segments
      for update to authenticated
      using (user_id = auth.uid())
      with check (user_id = auth.uid());
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'narration_segments' and policyname = 'narration_segments_owner_delete'
  ) then
    create policy "narration_segments_owner_delete" on public.narration_segments
      for delete to authenticated
      using (user_id = auth.uid());
  end if;
end $$;

grant select, insert, update, delete on public.narration_segments to authenticated;
grant select, insert, update, delete on public.narration_segments to service_role;

-- 4. Audio bookmarks linked to student, document, segment, page, and diagram context
create table if not exists public.audio_bookmarks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  document_id uuid references public.documents(id) on delete cascade,
  segment_id uuid references public.narration_segments(id) on delete set null,
  target_type text not null
    check (target_type in ('lesson', 'explanation', 'message', 'diagram', 'quiz', 'lab')),
  target_id text not null,
  position_seconds double precision not null check (position_seconds >= 0),
  excerpt_text text not null default '',
  page_number integer,
  diagram_component_id text,
  created_at timestamptz not null default now()
);

create index if not exists audio_bookmarks_user_doc_idx
  on public.audio_bookmarks (user_id, document_id, created_at desc);

alter table public.audio_bookmarks enable row level security;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'audio_bookmarks' and policyname = 'audio_bookmarks_owner_select'
  ) then
    create policy "audio_bookmarks_owner_select" on public.audio_bookmarks
      for select to authenticated
      using (user_id = auth.uid());
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'audio_bookmarks' and policyname = 'audio_bookmarks_owner_insert'
  ) then
    create policy "audio_bookmarks_owner_insert" on public.audio_bookmarks
      for insert to authenticated
      with check (user_id = auth.uid());
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'audio_bookmarks' and policyname = 'audio_bookmarks_owner_update'
  ) then
    create policy "audio_bookmarks_owner_update" on public.audio_bookmarks
      for update to authenticated
      using (user_id = auth.uid())
      with check (user_id = auth.uid());
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'audio_bookmarks' and policyname = 'audio_bookmarks_owner_delete'
  ) then
    create policy "audio_bookmarks_owner_delete" on public.audio_bookmarks
      for delete to authenticated
      using (user_id = auth.uid());
  end if;
end $$;

grant select, insert, update, delete on public.audio_bookmarks to authenticated;
grant select, insert, update, delete on public.audio_bookmarks to service_role;

-- 5. Quick Notes metadata on existing study_bundles (avoids duplicate notes table)
do $$
begin
  if exists (
    select 1 from information_schema.tables
    where table_schema = 'public' and table_name = 'study_bundles'
  ) then
    alter table public.study_bundles
      add column if not exists updated_at timestamptz not null default now();
    alter table public.study_bundles
      add column if not exists is_favorite boolean not null default false;
    alter table public.study_bundles
      add column if not exists tags text[] not null default '{}'::text[];
  end if;
end $$;

-- 6. Extend learning_log event types so audio, diagram, note, upload, lab, tutor
--    activities can appear in the day/week/month archive timeline.
do $$
begin
  if exists (
    select 1 from information_schema.tables
    where table_schema = 'public' and table_name = 'learning_log'
  ) then
    alter table public.learning_log
      drop constraint if exists learning_log_event_type_check;
    alter table public.learning_log
      add constraint learning_log_event_type_check
      check (
        event_type in (
          'quiz',
          'studied',
          'audio',
          'diagram',
          'note',
          'upload',
          'lab',
          'tutor'
        )
      );
  end if;
end $$;
