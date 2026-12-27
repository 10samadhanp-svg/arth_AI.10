-- Proposed Stage 4 grants and storage policy check.
-- Do NOT edit 001_init.sql. Review and run this in the Supabase SQL Editor
-- if your initial migration did not already grant service_role access to these tables.

grant usage on schema public to authenticated, service_role;

-- Server secret-key role (service_role) needs full access to ai_usage, documents, document_pages
grant select, insert, update, delete on public.ai_usage to service_role;
grant select, insert, update, delete on public.documents to service_role;
grant select, insert, update, delete on public.document_pages to service_role;

-- Signed-in students (authenticated) need owner-scoped CRUD on documents and document_pages
-- (RLS policies must remain enabled so users only access rows where user_id = auth.uid()).
grant select, insert, update, delete on public.documents to authenticated;
grant select, insert, update, delete on public.document_pages to authenticated;

-- Ensure private storage bucket exists with 15 MB limit and allowed MIME types (no SVG).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'documents',
  'documents',
  false,
  15728640,
  array['application/pdf', 'image/jpeg', 'image/png', 'audio/wav']
)
on conflict (id) do update
set
  public = false,
  file_size_limit = 15728640,
  allowed_mime_types = array['application/pdf', 'image/jpeg', 'image/png', 'audio/wav'];

-- Owner-folder storage policies: read, upload, and delete only inside {auth.uid()}/...
-- Note: retry flow deletes existing page PNGs before re-uploading (no UPDATE policy required).
do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'storage' and tablename = 'objects' and policyname = 'documents_owner_select'
  ) then
    create policy "documents_owner_select" on storage.objects
      for select to authenticated
      using (bucket_id = 'documents' and (storage.foldername(name))[1] = auth.uid()::text);
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'storage' and tablename = 'objects' and policyname = 'documents_owner_insert'
  ) then
    create policy "documents_owner_insert" on storage.objects
      for insert to authenticated
      with check (bucket_id = 'documents' and (storage.foldername(name))[1] = auth.uid()::text);
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'storage' and tablename = 'objects' and policyname = 'documents_owner_delete'
  ) then
    create policy "documents_owner_delete" on storage.objects
      for delete to authenticated
      using (bucket_id = 'documents' and (storage.foldername(name))[1] = auth.uid()::text);
  end if;
end $$;
