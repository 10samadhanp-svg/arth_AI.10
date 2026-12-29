-- Proposed additive migration for ArthAI Settings Step 2 (Interface language)
-- Keeps interface language completely separate from `preferred_language`
-- (which stores the AI explanation language).
-- Run manually in Supabase SQL Editor.

alter table public.profiles
  add column if not exists ui_language text not null default 'en'
  check (ui_language in ('en', 'mr', 'hi'));
