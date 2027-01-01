import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/api/auth";
import { ApiError, errorResponse } from "@/lib/api/errors";
import { parseJson } from "@/lib/api/validate";

const uuidSchema = z.string().uuid();

const patchBundleSchema = z.object({
  title: z.string().trim().min(1).max(160).optional(),
  body: z.string().trim().max(4000).optional(),
  subject: z.string().trim().min(1).max(120).optional(),
  isFavorite: z.boolean().optional(),
  tags: z.array(z.string().trim().min(1).max(32)).max(8).optional(),
});

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function PATCH(request: Request, context: RouteContext) {
  try {
    const { supabase, user } = await requireUser();
    const { id } = await context.params;
    if (!uuidSchema.safeParse(id).success) {
      throw new ApiError("NOT_FOUND", "Saved item not found.", false);
    }

    const body = await parseJson(request, patchBundleSchema);

    const { data: existing, error: loadErr } = await supabase
      .from("study_bundles")
      .select("id, title, subject, content")
      .eq("id", id)
      .eq("user_id", user.id)
      .maybeSingle();

    if (loadErr || !existing) {
      throw new ApiError("NOT_FOUND", "Saved item not found.", false);
    }

    const existingContent =
      existing.content && typeof existing.content === "object"
        ? (existing.content as Record<string, unknown>)
        : {};

    const nextContent =
      body.body !== undefined || body.tags !== undefined
        ? {
            ...existingContent,
            ...(body.body !== undefined
              ? { note: body.body, legacySummary: body.body.slice(0, 600) }
              : {}),
            ...(body.tags !== undefined ? { tags: body.tags } : {}),
          }
        : existingContent;

    const baseUpdate: Record<string, unknown> = {
      title: body.title ?? existing.title,
      subject: body.subject ?? existing.subject,
      content: nextContent,
    };

    const fullUpdate: Record<string, unknown> = { ...baseUpdate };
    if (body.isFavorite !== undefined) fullUpdate.is_favorite = body.isFavorite;
    if (body.tags !== undefined) fullUpdate.tags = body.tags;

    let res = await supabase
      .from("study_bundles")
      .update(fullUpdate)
      .eq("id", id)
      .eq("user_id", user.id)
      .select("id, title, subject, content, created_at")
      .single();

    // Graceful fallback if migration 011 columns (is_favorite/tags) aren't applied yet.
    if (
      res.error &&
      (res.error.code === "42703" || res.error.code === "PGRST204")
    ) {
      res = await supabase
        .from("study_bundles")
        .update(baseUpdate)
        .eq("id", id)
        .eq("user_id", user.id)
        .select("id, title, subject, content, created_at")
        .single();
    }

    if (res.error || !res.data) {
      console.error("Failed to update study bundle:", res.error);
      throw new ApiError("SERVER", "Could not update saved note.", true);
    }

    return NextResponse.json({
      id: res.data.id,
      title: res.data.title,
      subject: res.data.subject,
      content: res.data.content,
    });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  try {
    const { supabase, user } = await requireUser();
    const { id } = await context.params;
    if (!uuidSchema.safeParse(id).success) {
      throw new ApiError("NOT_FOUND", "Saved item not found.", false);
    }

    const { data: existing } = await supabase
      .from("study_bundles")
      .select("id")
      .eq("id", id)
      .eq("user_id", user.id)
      .maybeSingle();

    if (!existing) {
      throw new ApiError("NOT_FOUND", "Saved item not found.", false);
    }

    // Deletes ONLY the study_bundles row; never deletes the original document or files.
    const { error: deleteError } = await supabase
      .from("study_bundles")
      .delete()
      .eq("id", id)
      .eq("user_id", user.id);

    if (deleteError) {
      console.error("Failed to delete study bundle:", deleteError);
      throw new ApiError("SERVER", "Could not delete saved item.", true);
    }

    return NextResponse.json({ deleted: true });
  } catch (error) {
    return errorResponse(error);
  }
}
