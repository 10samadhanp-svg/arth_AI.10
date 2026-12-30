import { NextResponse } from "next/server";
import { requireUser } from "@/lib/api/auth";
import { ApiError, errorResponse } from "@/lib/api/errors";
import { VIDEO_DISCLAIMER } from "@/lib/video/analyze";

function isMissingVideoTableError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  const msg = (error.message ?? "").toLowerCase();
  return (
    error.code === "42P01" ||
    error.code === "PGRST205" ||
    msg.includes("video_lessons")
  );
}

/**
 * Read-only endpoint kept for backwards compatibility so previously saved
 * Stage 15A `video_lessons` rows still open in My Library.
 * New video and YouTube imports go through the unified upload box
 * (`POST /api/documents/video` and `POST /api/documents/link`).
 */
export async function GET() {
  try {
    const { supabase, user } = await requireUser();
    const { data, error } = await supabase
      .from("video_lessons")
      .select("id, video_id, canonical_url, title, language, sections, key_points, created_at")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(20);

    if (error && isMissingVideoTableError(error)) {
      return NextResponse.json({
        videos: [],
        storageAvailable: false,
      });
    }

    if (error) {
      console.error("Failed to list video lessons:", error);
      throw new ApiError("SERVER", "Could not load saved videos.", true);
    }

    return NextResponse.json({
      videos: (data ?? []).map((row) => ({
        id: row.id as string,
        videoId: row.video_id as string,
        canonicalUrl: row.canonical_url as string,
        title: row.title as string,
        language: row.language as string,
        sections: Array.isArray(row.sections) ? row.sections : [],
        keyPoints: Array.isArray(row.key_points) ? row.key_points : [],
        createdAt: row.created_at as string,
        disclaimer: VIDEO_DISCLAIMER,
      })),
      storageAvailable: true,
    });
  } catch (error) {
    return errorResponse(error);
  }
}
