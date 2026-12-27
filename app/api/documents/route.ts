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

    if (fileType !== "pdf" && fileType !== "jpg" && fileType !== "png") {
      throw new ApiError(
        "UNSUPPORTED_TYPE",
        "Only PDF, JPG, and PNG files are allowed.",
        false
      );
    }

    if (body.sizeBytes > MAX_FILE_SIZE_BYTES) {
      throw new ApiError(
        "FILE_TOO_LARGE",
        "File is larger than the 15 MB limit.",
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
      .select("id, title, subject, status, page_count, created_at")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false });

    if (error) {
      console.error("Failed to list documents:", error);
      throw new ApiError("SERVER", "Could not load your documents.", true);
    }

    const documents = (data ?? []).map((row) => ({
      id: row.id as string,
      title: row.title as string,
      subject: row.subject as string,
      status: row.status as string,
      pageCount: row.page_count as number,
      createdAt: row.created_at as string,
    }));

    return NextResponse.json({ documents });
  } catch (error) {
    return errorResponse(error);
  }
}
