import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

async function listFolderPaths(
  supabase: SupabaseClient,
  prefix: string
): Promise<string[]> {
  const { data, error } = await supabase.storage
    .from("documents")
    .list(prefix, { limit: 200 });

  if (error || !data) return [];

  const paths: string[] = [];
  for (const item of data) {
    if (!item.name) continue;
    // Storage returns folders with null id
    if (item.id === null) {
      const nested = await listFolderPaths(supabase, `${prefix}/${item.name}`);
      paths.push(...nested);
    } else {
      paths.push(`${prefix}/${item.name}`);
    }
  }
  return paths;
}

export async function removeDocumentFiles(
  supabase: SupabaseClient,
  userId: string,
  documentId: string
): Promise<void> {
  const paths = await listFolderPaths(supabase, `${userId}/${documentId}`);
  if (paths.length === 0) return;

  await supabase.storage.from("documents").remove(paths);
}
