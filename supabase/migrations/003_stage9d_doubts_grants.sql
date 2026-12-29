-- Proposed migration for ArthAI Stage 9D (Teacher Insights)
-- Does NOT modify 001_init.sql. Run this manually in Supabase SQL Editor if needed.

-- Optional idempotent seed key for synthetic demo doubts so running the seed script
-- twice can never create duplicates even at the database level.
alter table public.student_doubts
  add column if not exists seed_key text;

create unique index if not exists student_doubts_seed_key_idx
  on public.student_doubts (seed_key)
  where seed_key is not null;

-- Ensure the server-only secret key role (service_role) has table access to
-- doubts and clusters (student/teacher browser access remains blocked by RLS).
grant select, insert, update, delete on table public.student_doubts to service_role;
grant select, insert, update, delete on table public.doubt_clusters to service_role;
