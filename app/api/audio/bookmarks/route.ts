import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/api/auth";
import { ApiError, errorResponse } from "@/lib/api/errors";
import { parseJson } from "@/lib/api/validate";

const uuidSchema = z.string().uuid();

const TARGET_TYPES = [
  "lesson",
  "explanation",
  "message",
  "diagram",
  "quiz",
  "lab",
] as const;

const createBookmarkSchema = z.object({
  documentId: z.string().uuid().nullable().optional(),
  segmentId: z.string().uuid().nullable().optional(),
  targetType: z.enum(TARGET_TYPES),
  targetId: z.string().trim().min(1).max(160),
  positionSeconds: z.number().finite().min(0).max(86400),
  excerptText: z.string().trim().max(500).optional().default(""),
  pageNumber: z.number().int().positive().nullable().optional(),
  diagramComponentId: z.string().trim().max(120).nullable().optional(),
});

function isMissingTableError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  if (error.code === "42P01" || error.code === "PGRST205") return true;
  const msg = (error.message ?? "").toLowerCase();
  return msg.includes("audio_bookmarks") && msg.includes("does not exist");
}

export async function GET(request: Request) {
  try {
    const { supabase, user } = await requireUser();
    const { searchParams } = new URL(request.url);
    const documentId = searchParams.get("documentId");

    let query = supabase
      .from("audio_bookmarks")
      .select(
        "id, document_id, segment_id, target_type, target_id, position_seconds, excerpt_text, page_number, diagram_component_id, created_at"
      )
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(50);

    if (documentId) {
      if (!uuidSchema.safeParse(documentId).success) {
        throw new ApiError("VALIDATION", "Invalid document ID.", false);
      }
      query = query.eq("document_id", documentId);
    }

    const { data, error } = await query;

    if (isMissingTableError(error)) {
      return NextResponse.json({ bookmarks: [], tableAvailable: false });
    }
    if (error) {
      console.error("Failed to list audio bookmarks:", error);
      throw new ApiError("SERVER", "Could not load audio bookmarks.", true);
    }

    const bookmarks = (data ?? []).map((row) => ({
      id: row.id as string,
      documentId: (row.document_id as string | null) ?? null,
      segmentId: (row.segment_id as string | null) ?? null,
      targetType: row.target_type as string,
      targetId: row.target_id as string,
      positionSeconds: Number(row.position_seconds ?? 0),
      excerptText: (row.excerpt_text as string) ?? "",
      pageNumber: (row.page_number as number | null) ?? null,
      diagramComponentId: (row.diagram_component_id as string | null) ?? null,
      createdAt: row.created_at as string,
    }));

    return NextResponse.json({ bookmarks, tableAvailable: true });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const { supabase, user } = await requireUser();
    const body = await parseJson(request, createBookmarkSchema);

    if (body.documentId) {
      const { data: doc, error: docError } = await supabase
        .from("documents")
        .select("id")
        .eq("id", body.documentId)
        .eq("user_id", user.id)
        .maybeSingle();

      if (docError) {
        console.error("Failed to verify bookmark document ownership:", docError);
        throw new ApiError("SERVER", "Could not verify document.", true);
      }
      if (!doc) {
        throw new ApiError("NOT_FOUND", "Document not found.", false);
      }
    }

    const { data, error } = await supabase
      .from("audio_bookmarks")
      .insert({
        user_id: user.id,
        document_id: body.documentId ?? null,
        segment_id: body.segmentId ?? null,
        target_type: body.targetType,
        target_id: body.targetId,
        position_seconds: Math.round(body.positionSeconds * 100) / 100,
        excerpt_text: body.excerptText,
        page_number: body.pageNumber ?? null,
        diagram_component_id: body.diagramComponentId ?? null,
      })
      .select(
        "id, document_id, segment_id, target_type, target_id, position_seconds, excerpt_text, page_number, diagram_component_id, created_at"
      )
      .single();

    if (isMissingTableError(error)) {
      return NextResponse.json(
        {
          error: {
            code: "MIGRATION_REQUIRED",
            message:
              "Run migration 011_stage1_sync_and_preferences.sql in Supabase to save audio bookmarks.",
            retryable: false,
          },
        },
        { status: 503 }
      );
    }

    if (error || !data) {
      console.error("Failed to save audio bookmark:", error);
      throw new ApiError("SERVER", "Could not save audio bookmark.", true);
    }

    return NextResponse.json(
      {
        bookmark: {
          id: data.id as string,
          documentId: (data.document_id as string | null) ?? null,
          segmentId: (data.segment_id as string | null) ?? null,
          targetType: data.target_type as string,
          targetId: data.target_id as string,
          positionSeconds: Number(data.position_seconds ?? 0),
          excerptText: (data.excerpt_text as string) ?? "",
          pageNumber: (data.page_number as number | null) ?? null,
          diagramComponentId: (data.diagram_component_id as string | null) ?? null,
          createdAt: data.created_at as string,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(request: Request) {
  try {
    const { supabase, user } = await requireUser();
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");

    if (!id || !uuidSchema.safeParse(id).success) {
      throw new ApiError("VALIDATION", "Invalid bookmark ID.", false);
    }

    const { error } = await supabase
      .from("audio_bookmarks")
      .delete()
      .eq("id", id)
      .eq("user_id", user.id);

    if (isMissingTableError(error)) {
      return NextResponse.json(
        {
          error: {
            code: "MIGRATION_REQUIRED",
            message:
              "Run migration 011_stage1_sync_and_preferences.sql in Supabase first.",
            retryable: false,
          },
        },
        { status: 503 }
      );
    }

    if (error) {
      console.error("Failed to delete audio bookmark:", error);
      throw new ApiError("SERVER", "Could not delete audio bookmark.", true);
    }

    return NextResponse.json({ deleted: true });
  } catch (error) {
    return errorResponse(error);
  }
}
