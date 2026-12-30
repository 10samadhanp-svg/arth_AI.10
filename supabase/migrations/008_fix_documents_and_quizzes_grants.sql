-- Stage: Fix real database errors found in dev server logs
-- 1. Allow size_bytes >= 0 on public.documents (YouTube/web links have no stored binary)
-- 2. Grant SELECT on public.quizzes to authenticated so /api/tracker works with RLS
-- Safe & additive: deletes NO data and keeps RLS enabled on every table.
-- Run manually in Supabase Dashboard -> SQL Editor.

alter table public.documents
  drop constraint if exists documents_size_bytes_check;

alter table public.documents
  add constraint documents_size_bytes_check
  check (size_bytes >= 0);

-- Also ensure source_url exists if 007_unified_upload.sql has not been run yet
alter table public.documents
  add column if not exists source_url text;

-- Allow authenticated users to read their own quiz rows (RLS remains enforced)
grant select on public.quizzes to authenticated;
