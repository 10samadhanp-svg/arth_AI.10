import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/api/auth";
import { ApiError, errorResponse } from "@/lib/api/errors";
import { parseJson } from "@/lib/api/validate";
import {
  MAX_FILE_SIZE_BYTES,
  sanitizeDocumentTitle,
} from "@/lib/documents/file-signature";

const createDocumentSchema = z.object({
  fileName: z.string().min(1).max(255),
  fileType: z.string().min(1).max(20),
  sizeBytes: z.number().int().positive(),
  subject: z.string().min(1).max(160).default("Computer Organization and Architecture"),
});

export async function POST(request: Request) {
  try {
    const { supabase, user } = await requireUser();
    const body = await parseJson(request, createDocumentSchema);

    const normalizedType = body.fileType.trim().toLowerCase();
    const fileType = normalizedType === "jpeg" ? "jpg" : normalizedType;
    const isAllowed =
      fileType === "pdf" ||
      fileType === "jpg" ||
      fileType === "png" ||
      fileType === "mp4" ||
      fileType === "webm" ||
      fileType === "mov";

    if (!isAllowed) {
      throw new ApiError(
        "UNSUPPORTED_TYPE",
        "Only PDF, JPG, PNG, MP4, WebM, and MOV files are allowed.",
        false
      );
    }

    if (body.sizeBytes > MAX_FILE_SIZE_BYTES) {
      throw new ApiError(
        "FILE_TOO_LARGE",
        "File is larger than the 50 MB limit.",
        false
      );
    }

    const documentId = crypto.randomUUID();
    const filePath = `${user.id}/${documentId}/original.${fileType}`;
    const title = sanitizeDocumentTitle(body.fileName);

    const { error: insertError } = await supabase.from("documents").insert({
      id: documentId,
      user_id: user.id,
      title,
      subject: body.subject.trim(),
      file_path: filePath,
      file_type: fileType,
      size_bytes: body.sizeBytes,
      page_count: 0,
      status: "uploaded",
    });

    if (insertError) {
      console.error("Failed to create document record:", insertError);
      throw new ApiError(
        "SERVER",
        "Could not create document record.",
        false
      );
    }

    const { data: uploadData, error: uploadError } = await supabase.storage
      .from("documents")
      .createSignedUploadUrl(filePath);

    if (uploadError || !uploadData?.token) {
      // Clean up orphan row if signed URL fails
      await supabase.from("documents").delete().eq("id", documentId).eq("user_id", user.id);
      console.error("Failed to create signed upload URL:", uploadError);
      throw new ApiError(
        "SERVER",
        "Could not create upload link. Make sure the private 'documents' storage bucket and policies are configured.",
        false
      );
    }

    return NextResponse.json(
      {
        documentId,
        upload: {
          path: uploadData.path,
          token: uploadData.token,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    return errorResponse(error);
  }
}

export async function GET() {
  try {
    const { supabase, user } = await requireUser();

    const { data, error } = await supabase
      .from("documents")
      .select("id, title, subject, file_type, file_path, status, page_count, created_at")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false });

    if (error) {
      console.error("Failed to list documents:", error);
      throw new ApiError("SERVER", "Could not load your documents.", true);
    }

    // Check which documents actually have at least one saved page image (`image_path`).
    // This prevents YouTube/web/text docs (even if `file_type` fell back to "pdf")
    // from calling `/api/diagram/analyze` and hitting 404.
    const docIdsWithImages = new Set<string>();
    const { data: imgPages } = await supabase
      .from("document_pages")
      .select("document_id, image_path")
      .eq("user_id", user.id)
      .not("image_path", "is", null)
      .limit(500);

    for (const row of imgPages ?? []) {
      if (typeof row.document_id === "string" && typeof row.image_path === "string" && row.image_path) {
        docIdsWithImages.add(row.document_id);
      }
    }

    const documents = (data ?? []).map((row) => {
      const id = row.id as string;
      const rawType = ((row.file_type as string) ?? "pdf").toLowerCase();
      const filePath = ((row.file_path as string) ?? "").toLowerCase();

      let displayType = rawType;
      if (filePath.endsWith("/youtube.link")) displayType = "youtube";
      else if (filePath.endsWith("/web.link")) displayType = "web";
      else if (filePath.endsWith("/pasted.text")) displayType = "text";

      return {
        id,
        title: row.title as string,
        subject: row.subject as string,
        fileType: displayType,
        hasImages: docIdsWithImages.has(id),
        status: row.status as string,
        pageCount: row.page_count as number,
        createdAt: row.created_at as string,
      };
    });

    return NextResponse.json({ documents });
  } catch (error) {
    return errorResponse(error);
  }
}
