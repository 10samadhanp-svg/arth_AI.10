import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/api/auth";
import { ApiError, errorResponse } from "@/lib/api/errors";
import { removeDocumentFiles } from "@/lib/documents/storage-cleanup";

const uuidSchema = z.string().uuid();

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(_request: Request, context: RouteContext) {
  try {
    const { supabase, user } = await requireUser();
    const { id } = await context.params;
    if (!uuidSchema.safeParse(id).success) {
      throw new ApiError("NOT_FOUND", "Document not found.", false);
    }

    let doc: Record<string, unknown> | null = null;
    const primary = await supabase
      .from("documents")
      .select(
        "id, title, subject, file_path, file_type, status, error_message, page_count, source_url, teaching_board, last_page_number, created_at"
      )
      .eq("id", id)
      .eq("user_id", user.id)
      .maybeSingle();

    if (
      primary.error &&
      (primary.error.code === "42703" || primary.error.code === "PGRST204")
    ) {
      const mid = await supabase
        .from("documents")
        .select(
          "id, title, subject, file_path, file_type, status, error_message, page_count, source_url, created_at"
        )
        .eq("id", id)
        .eq("user_id", user.id)
        .maybeSingle();
      if (
        mid.error &&
        (mid.error.code === "42703" || mid.error.code === "PGRST204") &&
        (mid.error.message ?? "").toLowerCase().includes("source_url")
      ) {
        const fallback = await supabase
          .from("documents")
          .select(
            "id, title, subject, file_path, file_type, status, error_message, page_count, created_at"
          )
          .eq("id", id)
          .eq("user_id", user.id)
          .maybeSingle();
        if (fallback.error) {
          console.error("Failed to load document:", fallback.error);
          throw new ApiError("SERVER", "Could not load document.", true);
        }
        doc = fallback.data as Record<string, unknown> | null;
      } else if (mid.error) {
        console.error("Failed to load document:", mid.error);
        throw new ApiError("SERVER", "Could not load document.", true);
      } else {
        doc = mid.data as Record<string, unknown> | null;
      }
    } else if (primary.error) {
      console.error("Failed to load document:", primary.error);
      throw new ApiError("SERVER", "Could not load document.", true);
    } else {
      doc = primary.data as Record<string, unknown> | null;
    }

    if (!doc) {
      throw new ApiError("NOT_FOUND", "Document not found.", false);
    }

    const [{ data: pages }, { data: diagrams }] = await Promise.all([
      supabase
        .from("document_pages")
        .select("page_number, text, image_path, text_source")
        .eq("document_id", id)
        .eq("user_id", user.id)
        .order("page_number", { ascending: true }),
      supabase
        .from("diagrams")
        .select("id, page_number")
        .eq("document_id", id)
        .eq("user_id", user.id),
    ]);

    const diagramByPage = new Map<number, string>();
    for (const d of diagrams ?? []) {
      diagramByPage.set(d.page_number as number, d.id as string);
    }

    const pagesWithUrls = await Promise.all(
      (pages ?? []).map(async (page) => {
        const imagePath = page.image_path as string | null;
        let imageUrl: string | null = null;
        if (imagePath) {
          const { data: signed } = await supabase.storage
            .from("documents")
            .createSignedUrl(imagePath, 3600);
          imageUrl = signed?.signedUrl ?? null;
        }
        const pageNumber = page.page_number as number;
        return {
          pageNumber,
          text: (page.text as string) ?? "",
          textSource: (page.text_source as string) ?? "pdf",
          imageUrl,
          diagramId: diagramByPage.get(pageNumber) ?? null,
        };
      })
    );

    let originalFileUrl: string | null = null;
    const filePath = typeof doc.file_path === "string" ? doc.file_path : "";
    const hasStoredFile =
      filePath.length > 0 &&
      !filePath.startsWith("http://") &&
      !filePath.startsWith("https://");
    if (hasStoredFile) {
      const { data: signedOriginal } = await supabase.storage
        .from("documents")
        .createSignedUrl(filePath, 600);
      originalFileUrl = signedOriginal?.signedUrl ?? null;
    }

    const firstPageText = pagesWithUrls[0]?.text ?? "";
    const fallbackSourceMatch = /^Source:\s*(https?:\/\/\S+)/im.exec(firstPageText);
    const sourceUrl =
      (typeof doc.source_url === "string" && doc.source_url.trim()) ||
      (fallbackSourceMatch ? fallbackSourceMatch[1] : null);

    const filePathLower = filePath.toLowerCase();
    const rawFileType = ((doc.file_type as string) ?? "pdf").toLowerCase();
    let displayFileType = rawFileType;
    if (filePathLower.endsWith("/youtube.link")) displayFileType = "youtube";
    else if (filePathLower.endsWith("/web.link")) displayFileType = "web";
    else if (filePathLower.endsWith("/pasted.text")) displayFileType = "text";

    return NextResponse.json({
      id: doc.id,
      title: doc.title,
      subject: doc.subject,
      fileType: displayFileType,
      status: doc.status,
      errorMessage: doc.error_message,
      pageCount: doc.page_count,
      createdAt: doc.created_at,
      originalFileUrl,
      sourceUrl,
      teachingBoard:
        doc.teaching_board && typeof doc.teaching_board === "object"
          ? doc.teaching_board
          : {},
      lastPageNumber:
        typeof doc.last_page_number === "number" ? doc.last_page_number : null,
      pages: pagesWithUrls,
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
      throw new ApiError("NOT_FOUND", "Document not found.", false);
    }

    const { data: doc } = await supabase
      .from("documents")
      .select("id")
      .eq("id", id)
      .eq("user_id", user.id)
      .maybeSingle();

    if (!doc) {
      throw new ApiError("NOT_FOUND", "Document not found.", false);
    }

    await removeDocumentFiles(supabase, user.id, id);

    const { error: deleteError } = await supabase
      .from("documents")
      .delete()
      .eq("id", id)
      .eq("user_id", user.id);

    if (deleteError) {
      console.error("Failed to delete document:", deleteError);
      throw new ApiError("SERVER", "Could not delete document.", true);
    }

    return NextResponse.json({ deleted: true });
  } catch (error) {
    return errorResponse(error);
  }
}
