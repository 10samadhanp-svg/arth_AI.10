"use client";

import { createClient } from "@/lib/supabase/client";
import {
  MAX_FILE_SIZE_BYTES,
  MAX_PDF_PAGES,
  MAX_VIDEO_SIZE_BYTES,
  allowedTypeToMime,
  detectFileSignature,
  detectVideoSignature,
  extensionToAllowedType,
  extensionToVideoType,
  videoTypeToMime,
  type AllowedFileType,
  type AllowedVideoType,
} from "./file-signature";

export interface ProcessProgress {
  label: string;
  percent: number;
  warning?: string;
}

export interface ProcessDocumentResult {
  documentId: string;
  pageCount: number;
  pagesNeedingReview: number[];
  truncatedNotice?: string;
}

export interface ClientApiError {
  code: string;
  message: string;
}

const MAX_RENDER_WIDTH_PX = 1600;
const MIN_PDF_TEXT_CHARS = 30;
const MIN_TESSERACT_CONFIDENCE = 60;
const PROCESS_BATCH_SIZE = 10;

async function readApiError(response: Response): Promise<ClientApiError> {
  try {
    const json = (await response.json()) as {
      error?: { code?: string; message?: string };
    };
    return {
      code: json.error?.code ?? "SERVER",
      message: json.error?.message ?? "Request failed. Please try again.",
    };
  } catch {
    return {
      code: "SERVER",
      message: "Request failed. Please try again.",
    };
  }
}

function throwApiError(code: string, message: string): never {
  const err = new Error(message) as Error & { code?: string };
  err.code = code;
  throw err;
}

export async function validateUploadFile(file: File): Promise<AllowedFileType> {
  if (file.size === 0) {
    throwApiError("VALIDATION", "The selected file is empty.");
  }

  if (file.size > MAX_FILE_SIZE_BYTES) {
    throwApiError("FILE_TOO_LARGE", "File is larger than the 50 MB limit.");
  }

  const extType = extensionToAllowedType(file.name);
  if (!extType) {
    throwApiError(
      "UNSUPPORTED_TYPE",
      "Only PDF, JPG, and PNG files are supported (SVG is not allowed)."
    );
  }

  const headerBuffer = await file.slice(0, 16).arrayBuffer();
  const detected = detectFileSignature(new Uint8Array(headerBuffer));

  if (!detected || detected !== extType) {
    throwApiError(
      "UNSUPPORTED_TYPE",
      "The file contents do not match a valid PDF, JPG, or PNG file."
    );
  }

  return detected;
}

async function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) {
        resolve(blob);
      } else {
        reject(new Error("Could not render page image to PNG."));
      }
    }, "image/png");
  });
}

async function renderImageToPngBlob(file: Blob): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale =
    bitmap.width > MAX_RENDER_WIDTH_PX
      ? MAX_RENDER_WIDTH_PX / bitmap.width
      : 1;
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    bitmap.close();
    throw new Error("Canvas context is unavailable.");
  }

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();

  return canvasToPngBlob(canvas);
}

async function runTesseractOcr(
  pngBlob: Blob
): Promise<{ text: string; confidence: number }> {
  try {
    const tesseract = await import("tesseract.js");
    const result = await tesseract.recognize(pngBlob, "eng");
    return {
      text: (result.data.text ?? "").trim(),
      confidence:
        typeof result.data.confidence === "number" ? result.data.confidence : 0,
    };
  } catch {
    return { text: "", confidence: 0 };
  }
}

async function extractAndUploadPages(params: {
  documentId: string;
  fileBlob: Blob;
  fileType: AllowedFileType;
  userId: string;
  existingPageNumbers?: Set<number>;
  onProgress: (p: ProcessProgress) => void;
  onBatchReady?: (
    batch: Array<{
      pageNumber: number;
      text: string;
      imagePath: string;
      textSource: "pdf" | "tesseract" | "gemini";
      needsOcr: boolean;
    }>
  ) => Promise<void>;
}): Promise<{
  pages: Array<{
    pageNumber: number;
    text: string;
    imagePath: string;
    textSource: "pdf" | "tesseract" | "gemini";
    needsOcr: boolean;
  }>;
  truncatedNotice?: string;
}> {
  const {
    documentId,
    fileBlob,
    fileType,
    userId,
    existingPageNumbers,
    onProgress,
    onBatchReady,
  } = params;
  const supabase = createClient();

  const pages: Array<{
    pageNumber: number;
    text: string;
    imagePath: string;
    textSource: "pdf" | "tesseract" | "gemini";
    needsOcr: boolean;
  }> = [];

  const uploadPagePng = async (pageNumber: number, pngBlob: Blob) => {
    const imagePath = `${userId}/${documentId}/pages/${pageNumber}.png`;
    // Retry-safe: remove existing PNG first because policies allow read/insert/delete (no update).
    await supabase.storage.from("documents").remove([imagePath]);
    const { error } = await supabase.storage
      .from("documents")
      .upload(imagePath, pngBlob, {
        contentType: "image/png",
        upsert: false,
      });
    if (error) {
      throw new Error(`Could not upload page ${pageNumber} image.`);
    }
    return imagePath;
  };

  if (fileType === "pdf") {
    onProgress({ label: "Reading PDF pages...", percent: 25 });
    const pdfjs = await import("pdfjs-dist");
    pdfjs.GlobalWorkerOptions.workerSrc = new URL(
      "pdfjs-dist/build/pdf.worker.min.mjs",
      import.meta.url
    ).toString();

    const buffer = await fileBlob.arrayBuffer();
    const pdf = await pdfjs.getDocument({ data: buffer }).promise;
    const totalPages = pdf.numPages;
    const pagesToProcess = Math.min(totalPages, MAX_PDF_PAGES);
    const truncatedNotice =
      totalPages > MAX_PDF_PAGES
        ? `This PDF has ${totalPages} pages. Only the first ${MAX_PDF_PAGES} pages are processed.`
        : undefined;

    let pendingBatch: typeof pages = [];
    for (let pageNumber = 1; pageNumber <= pagesToProcess; pageNumber += 1) {
      if (existingPageNumbers?.has(pageNumber)) {
        const progressBase = 25 + Math.round((pageNumber / pagesToProcess) * 55);
        onProgress({
          label: `Skipping already processed page ${pageNumber} of ${pagesToProcess}...`,
          percent: progressBase,
          warning: truncatedNotice,
        });
        continue;
      }

      const progressBase = 25 + Math.round(((pageNumber - 1) / pagesToProcess) * 55);
      onProgress({
        label: `Extracting page ${pageNumber} of ${pagesToProcess}...`,
        percent: progressBase,
        warning: truncatedNotice,
      });

      const page = await pdf.getPage(pageNumber);
      const baseViewport = page.getViewport({ scale: 1 });
      const scale = Math.min(2, MAX_RENDER_WIDTH_PX / Math.max(1, baseViewport.width));
      const viewport = page.getViewport({ scale });

      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(viewport.width));
      canvas.height = Math.max(1, Math.round(viewport.height));
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        throw new Error("Canvas context is unavailable.");
      }

      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: ctx, canvas, viewport }).promise;

      const textContent = await page.getTextContent();
      const rawText = textContent.items
        .map((item) => ("str" in item ? item.str : ""))
        .join(" ")
        .replace(/\s+/g, " ")
        .trim();

      const pngBlob = await canvasToPngBlob(canvas);

      let finalText = rawText;
      let textSource: "pdf" | "tesseract" | "gemini" = "pdf";
      let needsOcr = false;

      if (finalText.length < MIN_PDF_TEXT_CHARS) {
        onProgress({
          label: `Running browser OCR on page ${pageNumber}...`,
          percent: Math.min(82, progressBase + 5),
          warning: truncatedNotice,
        });
        const ocr = await runTesseractOcr(pngBlob);
        if (ocr.text.length > 0) {
          finalText = ocr.text;
          textSource = "tesseract";
        }
        if (
          ocr.confidence < MIN_TESSERACT_CONFIDENCE ||
          finalText.length < 15
        ) {
          needsOcr = true;
        }
      }

      const imagePath = await uploadPagePng(pageNumber, pngBlob);
      const entry = { pageNumber, text: finalText, imagePath, textSource, needsOcr };
      pages.push(entry);
      pendingBatch.push(entry);

      if (onBatchReady && pendingBatch.length >= PROCESS_BATCH_SIZE) {
        await onBatchReady(pendingBatch);
        pendingBatch = [];
      }
    }

    if (onBatchReady && pendingBatch.length > 0) {
      await onBatchReady(pendingBatch);
    }

    return { pages, truncatedNotice };
  }

  // Single image upload (PNG / JPG)
  onProgress({ label: "Preparing image...", percent: 35 });
  const pngBlob = await renderImageToPngBlob(fileBlob);

  onProgress({ label: "Running browser OCR...", percent: 55 });
  const ocr = await runTesseractOcr(pngBlob);
  const needsOcr = ocr.confidence < MIN_TESSERACT_CONFIDENCE || ocr.text.length < 15;

  onProgress({ label: "Uploading page image...", percent: 72 });
  const imagePath = await uploadPagePng(1, pngBlob);

  pages.push({
    pageNumber: 1,
    text: ocr.text,
    imagePath,
    textSource: "tesseract",
    needsOcr,
  });

  return { pages };
}

export async function uploadAndProcessDocument(params: {
  file: File;
  subject?: string;
  onProgress: (p: ProcessProgress) => void;
}): Promise<ProcessDocumentResult> {
  const {
    file,
    subject = "Computer Organization and Architecture",
    onProgress,
  } = params;

  onProgress({ label: "Checking file signature...", percent: 5 });
  const fileType = await validateUploadFile(file);

  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    throwApiError("UNAUTHORIZED", "Please sign in before uploading.");
  }

  onProgress({ label: "Creating upload link...", percent: 12 });
  const createRes = await fetch("/api/documents", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      fileName: file.name,
      fileType,
      sizeBytes: file.size,
      subject,
    }),
  });

  if (!createRes.ok) {
    const apiErr = await readApiError(createRes);
    throwApiError(apiErr.code, apiErr.message);
  }

  const { documentId, upload } = (await createRes.json()) as {
    documentId: string;
    upload: { path: string; token: string };
  };

  onProgress({ label: "Uploading file directly to storage...", percent: 20 });
  const { error: uploadErr } = await supabase.storage
    .from("documents")
    .uploadToSignedUrl(upload.path, upload.token, file, {
      contentType: allowedTypeToMime(fileType),
    });

  if (uploadErr) {
    throw new Error("Could not upload file to private storage. Please try again.");
  }

  let latestPageCount = 0;
  const allReviewPages = new Set<number>();

  const saveBatch = async (
    batch: Array<{
      pageNumber: number;
      text: string;
      imagePath: string;
      textSource: "pdf" | "tesseract" | "gemini";
      needsOcr: boolean;
    }>
  ) => {
    const batchRes = await fetch(`/api/documents/${documentId}/process`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ pages: batch }),
    });
    if (!batchRes.ok) {
      const apiErr = await readApiError(batchRes);
      throwApiError(apiErr.code, apiErr.message);
    }
    const batchData = (await batchRes.json()) as {
      pageCount: number;
      pagesNeedingReview: number[];
    };
    latestPageCount = Math.max(latestPageCount, batchData.pageCount ?? 0);
    for (const num of batchData.pagesNeedingReview ?? []) {
      allReviewPages.add(num);
    }
  };

  const { pages, truncatedNotice } = await extractAndUploadPages({
    documentId,
    fileBlob: file,
    fileType,
    userId: user.id,
    onProgress,
    onBatchReady: saveBatch,
  });

  // For single images (no batch callback fired inside extractAndUploadPages), save once here.
  if (fileType !== "pdf" && pages.length > 0) {
    await saveBatch(pages);
  }

  onProgress({ label: "Ready!", percent: 100, warning: truncatedNotice });

  return {
    documentId,
    pageCount: Math.max(latestPageCount, pages.length),
    pagesNeedingReview: Array.from(allReviewPages).sort((a, b) => a - b),
    truncatedNotice,
  };
}

export async function retryProcessDocument(params: {
  documentId: string;
  originalFileUrl: string;
  fileType: AllowedFileType;
  onProgress: (p: ProcessProgress) => void;
}): Promise<ProcessDocumentResult> {
  const { documentId, originalFileUrl, fileType, onProgress } = params;

  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    throwApiError("UNAUTHORIZED", "Please sign in to retry processing.");
  }

  onProgress({ label: "Loading stored file...", percent: 15 });
  const fileRes = await fetch(originalFileUrl);
  if (!fileRes.ok) {
    throw new Error("Could not download the stored file for retry.");
  }
  const fileBlob = await fileRes.blob();

  // Check which pages were already saved so processing resumes instead of restarting at page 1.
  const existingPageNumbers = new Set<number>();
  try {
    const existingRes = await fetch(`/api/documents/${documentId}`);
    if (existingRes.ok) {
      const existingJson = (await existingRes.json()) as {
        pages?: Array<{ pageNumber: number; text?: string }>;
      };
      for (const p of existingJson.pages ?? []) {
        if (typeof p.pageNumber === "number" && (p.text ?? "").trim().length > 0) {
          existingPageNumbers.add(p.pageNumber);
        }
      }
    }
  } catch {
    // Fall back to full re-processing if metadata fetch fails.
  }

  let latestPageCount = existingPageNumbers.size;
  const allReviewPages = new Set<number>();

  const saveBatch = async (
    batch: Array<{
      pageNumber: number;
      text: string;
      imagePath: string;
      textSource: "pdf" | "tesseract" | "gemini";
      needsOcr: boolean;
    }>
  ) => {
    const batchRes = await fetch(`/api/documents/${documentId}/process`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ pages: batch }),
    });
    if (!batchRes.ok) {
      const apiErr = await readApiError(batchRes);
      throwApiError(apiErr.code, apiErr.message);
    }
    const batchData = (await batchRes.json()) as {
      pageCount: number;
      pagesNeedingReview: number[];
    };
    latestPageCount = Math.max(latestPageCount, batchData.pageCount ?? 0);
    for (const num of batchData.pagesNeedingReview ?? []) {
      allReviewPages.add(num);
    }
  };

  const { pages, truncatedNotice } = await extractAndUploadPages({
    documentId,
    fileBlob,
    fileType,
    userId: user.id,
    existingPageNumbers,
    onProgress,
    onBatchReady: saveBatch,
  });

  if (fileType !== "pdf" && pages.length > 0) {
    await saveBatch(pages);
  }

  if (pages.length === 0 && existingPageNumbers.size > 0) {
    onProgress({ label: "All pages already processed!", percent: 100, warning: truncatedNotice });
    return {
      documentId,
      pageCount: latestPageCount,
      pagesNeedingReview: [],
      truncatedNotice,
    };
  }

  onProgress({ label: "Ready!", percent: 100, warning: truncatedNotice });

  return {
    documentId,
    pageCount: Math.max(latestPageCount, pages.length),
    pagesNeedingReview: Array.from(allReviewPages).sort((a, b) => a - b),
    truncatedNotice,
  };
}

export async function validateVideoFile(file: File): Promise<AllowedVideoType> {
  if (file.size === 0) {
    throwApiError("VALIDATION", "The selected video file is empty.");
  }

  if (file.size > MAX_VIDEO_SIZE_BYTES) {
    throwApiError("FILE_TOO_LARGE", "Video file is larger than the 50 MB limit.");
  }

  const extType = extensionToVideoType(file.name);
  if (!extType) {
    throwApiError(
      "UNSUPPORTED_TYPE",
      "Only MP4, WebM, and MOV video files are supported."
    );
  }

  const headerBuffer = await file.slice(0, 32).arrayBuffer();
  const detected = detectVideoSignature(new Uint8Array(headerBuffer));
  if (!detected) {
    throwApiError(
      "UNSUPPORTED_TYPE",
      "The file contents do not match a valid MP4, WebM, or MOV video."
    );
  }

  return detected;
}

export async function uploadAndProcessVideo(params: {
  file: File;
  language: string;
  onProgress: (p: ProcessProgress) => void;
}): Promise<{ documentId: string; pageCount: number }> {
  const { file, language, onProgress } = params;

  onProgress({ label: "Checking video format...", percent: 8 });
  const videoType = await validateVideoFile(file);

  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    throwApiError("UNAUTHORIZED", "Please sign in before uploading.");
  }

  onProgress({ label: "Creating private upload link...", percent: 18 });
  const createRes = await fetch("/api/documents", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      fileName: file.name,
      fileType: videoType,
      sizeBytes: file.size,
      subject: "Video Lesson",
    }),
  });

  if (!createRes.ok) {
    const apiErr = await readApiError(createRes);
    throwApiError(apiErr.code, apiErr.message);
  }

  const { documentId, upload } = (await createRes.json()) as {
    documentId: string;
    upload: { path: string; token: string };
  };

  onProgress({ label: "Uploading video directly to private storage...", percent: 38 });
  const { error: uploadErr } = await supabase.storage
    .from("documents")
    .uploadToSignedUrl(upload.path, upload.token, file, {
      contentType: videoTypeToMime(videoType),
    });

  if (uploadErr) {
    throw new Error("Could not upload video to private storage. Please try again.");
  }

  onProgress({ label: "Sending video to Gemini for timestamped sections...", percent: 68 });
  const analyzeRes = await fetch("/api/documents/video", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ documentId, language }),
  });

  if (!analyzeRes.ok) {
    const apiErr = await readApiError(analyzeRes);
    throwApiError(apiErr.code, apiErr.message);
  }

  const data = (await analyzeRes.json()) as { pageCount?: number };
  onProgress({ label: "Ready! Raw video removed from storage.", percent: 100 });

  return {
    documentId,
    pageCount: data.pageCount ?? 1,
  };
}
