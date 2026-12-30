import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/api/auth";
import { ApiError, errorResponse } from "@/lib/api/errors";
import {
  VIDEO_DAILY_LIMIT,
  bumpDailyUsage,
  checkDailyQuotaAvailable,
} from "@/lib/api/quota";
import { parseJson } from "@/lib/api/validate";
import { SUPPORTED_LANGUAGES } from "@/lib/ai/schemas";
import {
  MAX_LINK_BYTES,
  allowedTypeToMime,
  detectFileSignature,
  sanitizeDocumentTitle,
} from "@/lib/documents/file-signature";
import { extractTextFromHtml } from "@/lib/net/html-text";
import {
  SafeFetchError,
  safeFetchPublicUrl,
  validatePublicHttpUrl,
} from "@/lib/net/safe-fetch";
import {
  MAX_YOUTUBE_DURATION_SECONDS,
  VIDEO_DISCLAIMER,
  analyzeYouTubeWithGemini,
  buildVideoDocumentPages,
} from "@/lib/video/analyze";
import { parseYouTubeUrl } from "@/lib/video/youtube";

export const maxDuration = 120;

const importLinkSchema = z.object({
  url: z.string().trim().min(1, "Please paste a link.").max(1000),
  language: z.enum(SUPPORTED_LANGUAGES).default("en"),
});

async function insertDocumentRow(params: {
  supabase: Awaited<ReturnType<typeof requireUser>>["supabase"];
  userId: string;
  documentId: string;
  title: string;
  subject: string;
  filePath: string;
  fileType: string;
  sizeBytes: number;
  pageCount: number;
  status: string;
  sourceUrl: string;
}) {
  const baseRow = {
    id: params.documentId,
    user_id: params.userId,
    title: params.title,
    subject: params.subject,
    file_path: params.filePath,
    file_type: params.fileType,
    size_bytes: params.sizeBytes,
    page_count: params.pageCount,
    status: params.status,
  };

  let res = await params.supabase
    .from("documents")
    .insert({ ...baseRow, source_url: params.sourceUrl });

  // Gracefully retry without `source_url` if migration 007 has not been run yet.
  if (
    res.error &&
    (res.error.code === "42703" || res.error.code === "PGRST204") &&
    (res.error.message ?? "").toLowerCase().includes("source_url")
  ) {
    res = await params.supabase.from("documents").insert(baseRow);
  }

  // If an older CHECK constraint rejects `youtube`/`web` file_type, retry with `pdf`.
  if (
    res.error &&
    res.error.code === "23514" &&
    (params.fileType === "youtube" || params.fileType === "web")
  ) {
    res = await params.supabase
      .from("documents")
      .insert({ ...baseRow, file_type: "pdf" });
  }

  if (res.error) {
    console.error("Failed to create link document:", res.error);
    throw new ApiError("SERVER", "Could not save imported link.", true);
  }
}

export async function POST(request: Request) {
  try {
    const { supabase, user } = await requireUser();
    const body = await parseJson(request, importLinkSchema);

    // 1. Validate scheme and block private/localhost URLs immediately.
    const tTotalStart = performance.now();
    const tValidateStart = performance.now();
    let validatedUrl: URL;
    try {
      validatedUrl = validatePublicHttpUrl(body.url);
    } catch (err) {
      if (err instanceof SafeFetchError) {
        throw new ApiError("VALIDATION", err.message, false);
      }
      throw new ApiError("VALIDATION", "Please enter a valid public link.", false);
    }
    const validateMs = Math.round(performance.now() - tValidateStart);

    // 2. Public YouTube video link → check cache first, then Gemini low-res (max 30 min).
    const yt = parseYouTubeUrl(validatedUrl.toString());
    if (yt) {
      const tCacheStart = performance.now();
      let cachedDocId: string | null = null;
      let cachedTitle: string | null = null;

      // Primary cache lookup by `source_url` (if migration 007/008 is applied)
      const bySource = await supabase
        .from("documents")
        .select("id, title, page_count")
        .eq("user_id", user.id)
        .eq("source_url", yt.canonicalUrl)
        .eq("status", "ready")
        .order("created_at", { ascending: false })
        .limit(1);

      if (!bySource.error && bySource.data && bySource.data[0]?.id) {
        cachedDocId = bySource.data[0].id as string;
        cachedTitle = bySource.data[0].title as string;
      } else {
        // Fallback cache lookup when `source_url` column does not exist yet
        const byPage = await supabase
          .from("document_pages")
          .select("document_id, text")
          .eq("user_id", user.id)
          .eq("page_number", 1)
          .ilike("text", `%Source: ${yt.canonicalUrl}%`)
          .limit(1);

        if (!byPage.error && byPage.data && byPage.data[0]?.document_id) {
          cachedDocId = byPage.data[0].document_id as string;
          const firstLine = ((byPage.data[0].text as string) ?? "").split("\n")[0];
          cachedTitle = firstLine?.trim() || "Saved Video Lesson";
        }
      }
      const cacheLookupMs = Math.round(performance.now() - tCacheStart);

      if (cachedDocId) {
        const totalMs = Math.round(performance.now() - tTotalStart);
        const timings = {
          validateMs,
          cacheLookupMs,
          quotaCheckMs: 0,
          geminiMs: 0,
          dbSaveMs: 0,
          totalMs,
        };
        return NextResponse.json(
          {
            documentId: cachedDocId,
            kind: "youtube",
            title: cachedTitle ?? "Saved Video Lesson",
            sourceUrl: yt.canonicalUrl,
            cached: true,
            disclaimer: VIDEO_DISCLAIMER,
            maxDurationSeconds: MAX_YOUTUBE_DURATION_SECONDS,
            timings,
          },
          {
            headers: {
              "Server-Timing": `validate;dur=${validateMs}, cache;dur=${cacheLookupMs}, total;dur=${totalMs}`,
              "Cache-Control": "no-store",
            },
          }
        );
      }

      const tQuotaStart = performance.now();
      await checkDailyQuotaAvailable({
        userId: user.id,
        kind: "video_analyze",
        limit: VIDEO_DAILY_LIMIT,
      });
      const quotaCheckMs = Math.round(performance.now() - tQuotaStart);

      const analysis = await analyzeYouTubeWithGemini({
        canonicalUrl: yt.canonicalUrl,
        language: body.language,
      });

      if (!analysis.ok) {
        if (analysis.code === "AI_QUOTA") {
          throw new ApiError("AI_QUOTA", analysis.message, false);
        }
        if (analysis.code === "NOT_CONFIGURED") {
          throw new ApiError("SERVER", analysis.message, false);
        }
        if (analysis.code === "VALIDATION") {
          throw new ApiError("VALIDATION", analysis.message, false);
        }
        throw new ApiError("AI_BAD_OUTPUT", analysis.message, true);
      }

      await bumpDailyUsage({
        userId: user.id,
        kind: "video_analyze",
        limit: VIDEO_DAILY_LIMIT,
      });

      const tSaveStart = performance.now();
      const documentId = crypto.randomUUID();
      const pages = buildVideoDocumentPages({
        data: analysis.data,
        sourceUrl: yt.canonicalUrl,
      });
      // Use actual UTF-8 byte length (>= 1) so `documents_size_bytes_check` (size_bytes > 0) passes!
      const summaryBytes = Math.max(
        1,
        new TextEncoder().encode(pages.map((p) => p.text).join("\n\n")).byteLength
      );

      await insertDocumentRow({
        supabase,
        userId: user.id,
        documentId,
        title: analysis.data.title.slice(0, 120),
        subject: "Video Lesson",
        filePath: `${user.id}/${documentId}/youtube.link`,
        fileType: "youtube",
        sizeBytes: summaryBytes,
        pageCount: pages.length,
        status: "ready",
        sourceUrl: yt.canonicalUrl,
      });

      const pageRows = pages.map((p) => ({
        document_id: documentId,
        user_id: user.id,
        page_number: p.pageNumber,
        text: p.text,
        image_path: null,
        text_source: "gemini",
      }));

      const { error: pagesErr } = await supabase
        .from("document_pages")
        .upsert(pageRows, { onConflict: "document_id,page_number" });

      if (pagesErr) {
        console.error("Failed to save YouTube document pages:", pagesErr);
        throw new ApiError("SERVER", "Could not save video sections.", true);
      }
      const dbSaveMs = Math.round(performance.now() - tSaveStart);
      const totalMs = Math.round(performance.now() - tTotalStart);
      const timings = {
        validateMs,
        cacheLookupMs,
        quotaCheckMs,
        geminiMs: analysis.meta.geminiMs,
        dbSaveMs,
        totalMs,
      };

      console.info(
        `[youtube-import] total=${totalMs}ms validate=${validateMs}ms cache=${cacheLookupMs}ms quota=${quotaCheckMs}ms gemini=${analysis.meta.geminiMs}ms save=${dbSaveMs}ms lowRes=${analysis.meta.usedLowRes} videoMeta=${analysis.meta.usedVideoMetadata}`
      );

      return NextResponse.json(
        {
          documentId,
          kind: "youtube",
          title: analysis.data.title,
          pageCount: pages.length,
          sourceUrl: yt.canonicalUrl,
          disclaimer: VIDEO_DISCLAIMER,
          cached: false,
          maxDurationSeconds: analysis.meta.maxDurationSeconds,
          usedLowRes: analysis.meta.usedLowRes,
          usedVideoMetadata: analysis.meta.usedVideoMetadata,
          timings,
        },
        {
          status: 201,
          headers: {
            "Server-Timing": `validate;dur=${validateMs}, cache;dur=${cacheLookupMs}, quota;dur=${quotaCheckMs}, gemini;dur=${analysis.meta.geminiMs}, save;dur=${dbSaveMs}, total;dur=${totalMs}`,
            "Cache-Control": "no-store",
          },
        }
      );
    }

    // 3. Direct PDF, image, or public HTML web page (SSRF-safe fetch with redirect checks).
    let fetched;
    try {
      fetched = await safeFetchPublicUrl(validatedUrl.toString(), {
        maxBytes: MAX_LINK_BYTES,
      });
    } catch (err) {
      if (err instanceof SafeFetchError) {
        const code = err.code === "TOO_LARGE" ? "FILE_TOO_LARGE" : "VALIDATION";
        throw new ApiError(code, err.message, err.code === "TIMEOUT");
      }
      throw new ApiError("VALIDATION", "Could not fetch that link.", false);
    }

    const documentId = crypto.randomUUID();
    const detectedFile = detectFileSignature(fetched.bytes);

    // 3a. Direct PDF or image file link
    if (detectedFile === "pdf" || detectedFile === "png" || detectedFile === "jpg") {
      const filePath = `${user.id}/${documentId}/original.${detectedFile}`;
      const mime = allowedTypeToMime(detectedFile);

      const urlObj = new URL(fetched.finalUrl);
      const lastSegment = urlObj.pathname.split("/").filter(Boolean).pop() ?? "";
      const title = sanitizeDocumentTitle(
        decodeURIComponent(lastSegment || urlObj.hostname)
      );

      await insertDocumentRow({
        supabase,
        userId: user.id,
        documentId,
        title,
        subject: "Imported Link",
        filePath,
        fileType: detectedFile,
        sizeBytes: fetched.bytes.byteLength,
        pageCount: 0,
        status: "uploaded",
        sourceUrl: fetched.finalUrl,
      });

      const { error: uploadErr } = await supabase.storage
        .from("documents")
        .upload(filePath, fetched.bytes, {
          contentType: mime,
          upsert: false,
        });

      if (uploadErr) {
        await supabase
          .from("documents")
          .delete()
          .eq("id", documentId)
          .eq("user_id", user.id);
        console.error("Failed to store downloaded link file:", uploadErr);
        throw new ApiError("SERVER", "Could not store imported file.", true);
      }

      const { data: signed } = await supabase.storage
        .from("documents")
        .createSignedUrl(filePath, 600);

      return NextResponse.json(
        {
          documentId,
          kind: detectedFile,
          fileType: detectedFile,
          title,
          sourceUrl: fetched.finalUrl,
          needsClientProcess: true,
          originalFileUrl: signed?.signedUrl ?? null,
        },
        { status: 201 }
      );
    }

    // 3b. Public HTML or plain-text web page
    const isHtml =
      fetched.contentType.includes("text/html") ||
      fetched.contentType.includes("application/xhtml");
    const isPlain = fetched.contentType.startsWith("text/plain");

    if (!isHtml && !isPlain) {
      throw new ApiError(
        "UNSUPPORTED_TYPE",
        `Unsupported link type (${fetched.contentType || "unknown"}). Use a public web page, PDF, JPG, PNG, or YouTube video link.`,
        false
      );
    }

    const rawText = new TextDecoder("utf-8", { fatal: false }).decode(fetched.bytes);
    const urlObj = new URL(fetched.finalUrl);

    const extracted = isHtml
      ? extractTextFromHtml(rawText, urlObj.hostname)
      : {
          title: sanitizeDocumentTitle(urlObj.pathname.split("/").pop() || urlObj.hostname),
          text: rawText.trim(),
          pages: [rawText.trim().slice(0, 3200)].filter(Boolean),
        };

    if (extracted.pages.length === 0 || extracted.text.length < 20) {
      throw new ApiError(
        "VALIDATION",
        "This web page did not contain enough readable text (it may require login or JavaScript to load).",
        false
      );
    }

    // Prepend source citation line on page 1 so Tutor/Quiz always cite the origin link.
    const pagesWithSource = extracted.pages.map((p, idx) => ({
      pageNumber: idx + 1,
      text: idx === 0 ? `Source: ${fetched.finalUrl}\n\n${p}` : p,
    }));

    const sizeBytes = Math.max(1, fetched.bytes.byteLength);
    await insertDocumentRow({
      supabase,
      userId: user.id,
      documentId,
      title: extracted.title,
      subject: "Web Article",
      filePath: `${user.id}/${documentId}/web.link`,
      fileType: "web",
      sizeBytes,
      pageCount: pagesWithSource.length,
      status: "ready",
      sourceUrl: fetched.finalUrl,
    });

    const rows = pagesWithSource.map((p) => ({
      document_id: documentId,
      user_id: user.id,
      page_number: p.pageNumber,
      text: p.text,
      image_path: null,
      text_source: "pdf",
    }));

    const { error: pageErr } = await supabase
      .from("document_pages")
      .upsert(rows, { onConflict: "document_id,page_number" });

    if (pageErr) {
      console.error("Failed to save web page text:", pageErr);
      throw new ApiError("SERVER", "Could not save imported web page.", true);
    }

    return NextResponse.json(
      {
        documentId,
        kind: "web",
        title: extracted.title,
        pageCount: pagesWithSource.length,
        sourceUrl: fetched.finalUrl,
      },
      { status: 201 }
    );
  } catch (error) {
    return errorResponse(error);
  }
}
