import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/api/auth";
import { ApiError, errorResponse } from "@/lib/api/errors";

const uuidSchema = z.string().uuid();

interface RouteContext {
  params: Promise<{ id: string }>;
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
