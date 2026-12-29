-- Stage 14: Raise private 'documents' storage bucket upload limit to 50 MB (Supabase Free max per file)
-- Run manually in Supabase Dashboard -> SQL Editor (or update bucket limit in Storage settings).

update storage.buckets
set file_size_limit = 52428800
where id = 'documents';
