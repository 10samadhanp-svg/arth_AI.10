import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/api/auth";
import { ApiError, errorResponse } from "@/lib/api/errors";
import { parseJson } from "@/lib/api/validate";

const textDocumentSchema = z.object({
  title: z.string().trim().min(2, "Please enter a short title.").max(120),
  text: z
    .string()
    .trim()
    .min(80, "Please paste at least 80 characters of study notes so ArthAI can work strictly from your material.")
    .max(100000, "Pasted text must be 100,000 characters or fewer."),
  subject: z.string().trim().min(1).max(120).optional().default("Pasted Notes"),
});

function chunkTextIntoPages(raw: string, chunkSize = 3200, maxPages = 30): string[] {
  const clean = raw.replace(/\r\n/g, "\n").trim();
  const pages: string[] = [];
  let cursor = 0;

  while (cursor < clean.length && pages.length < maxPages) {
    let end = Math.min(cursor + chunkSize, clean.length);
    if (end < clean.length) {
      const lastBreak = clean.lastIndexOf("\n", end);
      if (lastBreak > cursor + chunkSize * 0.6) {
        end = lastBreak;
      } else {
        const lastSpace = clean.lastIndexOf(" ", end);
        if (lastSpace > cursor + chunkSize * 0.6) {
          end = lastSpace;
        }
      }
    }
    const piece = clean.slice(cursor, end).trim();
    if (piece) pages.push(piece);
    cursor = end;
  }

  return pages;
}

export async function POST(request: Request) {
  try {
    const { supabase, user } = await requireUser();
    const body = await parseJson(request, textDocumentSchema);

    const pages = chunkTextIntoPages(body.text);
    if (pages.length === 0) {
      throw new ApiError("VALIDATION", "Please paste readable study text.", false);
    }

    const documentId = crypto.randomUUID();
    const sizeBytes = Math.max(1, new TextEncoder().encode(body.text).byteLength);

    const baseRow = {
      id: documentId,
      user_id: user.id,
      title: body.title,
      subject: body.subject,
      file_path: `${user.id}/${documentId}/pasted.text`,
      file_type: "text",
      size_bytes: sizeBytes,
      page_count: pages.length,
      status: "ready",
    };

    let insertRes = await supabase.from("documents").insert(baseRow);

    // Gracefully fall back if an older CHECK constraint on `documents.file_type`
    // rejects "text" (the `file_path` ending in `.text` still marks it text-only).
    if (insertRes.error && insertRes.error.code === "23514") {
      insertRes = await supabase
        .from("documents")
        .insert({ ...baseRow, file_type: "pdf" });
    }

    if (insertRes.error) {
      console.error("Failed to create pasted text document:", insertRes.error);
      throw new ApiError("SERVER", "Could not save pasted notes.", true);
    }

    const pageRows = pages.map((text, idx) => ({
      document_id: documentId,
      user_id: user.id,
      page_number: idx + 1,
      text,
      image_path: null,
      text_source: "pdf",
    }));

    const { error: pagesErr } = await supabase
      .from("document_pages")
      .upsert(pageRows, { onConflict: "document_id,page_number" });

    if (pagesErr) {
      console.error("Failed to save pasted text pages:", pagesErr);
      throw new ApiError("SERVER", "Could not save pasted note pages.", true);
    }

    return NextResponse.json(
      {
        documentId,
        title: body.title,
        pageCount: pages.length,
        kind: "text",
      },
      { status: 201 }
    );
  } catch (error) {
    return errorResponse(error);
  }
}
