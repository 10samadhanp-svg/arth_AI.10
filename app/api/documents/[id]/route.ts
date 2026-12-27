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
    const { id } = await context.params;
    if (!uuidSchema.safeParse(id).success) {
      throw new ApiError("NOT_FOUND", "Document not found.", false);
    }

    const { supabase, user } = await requireUser();

    const { data: doc, error: docError } = await supabase
      .from("documents")
      .select(
        "id, title, subject, file_path, file_type, status, error_message, page_count, created_at"
      )
      .eq("id", id)
      .eq("user_id", user.id)
      .maybeSingle();

    if (docError) {
      console.error("Failed to load document:", docError);
      throw new ApiError("SERVER", "Could not load document.", true);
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
    if (typeof doc.file_path === "string" && doc.file_path) {
      const { data: signedOriginal } = await supabase.storage
        .from("documents")
        .createSignedUrl(doc.file_path, 600);
      originalFileUrl = signedOriginal?.signedUrl ?? null;
    }

    return NextResponse.json({
      id: doc.id,
      title: doc.title,
      subject: doc.subject,
      fileType: doc.file_type,
      status: doc.status,
      errorMessage: doc.error_message,
      pageCount: doc.page_count,
      createdAt: doc.created_at,
      originalFileUrl,
      pages: pagesWithUrls,
    });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  try {
    const { id } = await context.params;
    if (!uuidSchema.safeParse(id).success) {
      throw new ApiError("NOT_FOUND", "Document not found.", false);
    }

    const { supabase, user } = await requireUser();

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
