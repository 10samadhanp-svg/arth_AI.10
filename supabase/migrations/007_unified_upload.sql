-- Stage: Unified Upload Box (optional additive migration)
-- Adds nullable `source_url` to `public.documents` so web-page, PDF/image-link,
-- and YouTube documents display their clickable source link in Studio/Tutor.
-- Safe to run manually in Supabase Dashboard -> SQL Editor.
-- The app works gracefully even before this migration is run (source links
-- are also stored inside page 1 text as a fallback).

alter table public.documents
  add column if not exists source_url text;

-- Note: if your `001_init.sql` created a CHECK constraint on `documents.file_type`
-- that allows only ('pdf','jpg','png'), run the block below to allow video/link types:
-- do $$
-- declare
--   c record;
-- begin
--   for c in
--     select conname
--     from pg_constraint
--     where conrelid = 'public.documents'::regclass
--       and contype = 'c'
--       and pg_get_constraintdef(oid) ilike '%file_type%'
--   loop
--     execute format('alter table public.documents drop constraint %I', c.conname);
--   end loop;
-- end $$;
-- alter table public.documents
--   add constraint documents_file_type_check
--   check (file_type in ('pdf', 'jpg', 'jpeg', 'png', 'mp4', 'webm', 'mov', 'youtube', 'web'));
