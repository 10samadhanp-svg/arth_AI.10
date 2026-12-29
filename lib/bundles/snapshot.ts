export const BUNDLE_ITEM_TYPES = [
  "lesson",
  "diagram",
  "concept",
  "note",
] as const;

export type BundleItemType = (typeof BUNDLE_ITEM_TYPES)[number];

export interface LessonSnapshot {
  sourceId: string;
  title: string;
  subject: string;
  fileType: string;
  pageCount: number;
  previewText: string;
  pageImagePaths: string[];
}

export interface DiagramSnapshot {
  sourceId: string;
  documentId: string;
  pageNumber: number;
  title: string;
  description: string;
  componentCount: number;
  componentNames: string[];
  imagePath: string | null;
  model: string | null;
}

export interface ConceptSnapshot {
  sourceId: string;
  documentId: string | null;
  concept: string;
  language: string;
  level: string;
  original: string | null;
  simpleEnglish: string;
  localized: string;
  terms: Array<{ term: string; meaning: string }>;
  analogy: string;
  takeaway: string;
  pageRefs: number[];
  audioPath: string | null;
}

export interface NoteSnapshot {
  sourceId: string;
  conversationId: string;
  documentId: string;
  language: string;
  foundInDocument: boolean;
  pageRefs: number[];
  fromDocument: {
    explanation: string;
    steps: string[];
    example: string | null;
    takeaway: string | null;
  } | null;
  generalKnowledge: {
    explanation: string;
    steps: string[];
    example: string | null;
    takeaway: string | null;
  } | null;
  legacySummary: string | null;
  note: string | null;
  practiceQuestion: string | null;
}

export type BundleSnapshot =
  | LessonSnapshot
  | DiagramSnapshot
  | ConceptSnapshot
  | NoteSnapshot;

/**
 * Strips query-string signed URLs if anything accidentally looks like one,
 * keeping only clean relative Supabase storage object paths.
 */
export function sanitizeStoragePath(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (
    trimmed.startsWith("http://") ||
    trimmed.startsWith("https://") ||
    trimmed.includes("?token=") ||
    trimmed.includes("/object/sign/")
  ) {
    return null;
  }
  return trimmed;
}

/**
 * Finds an existing bundle ID for the same (itemType, sourceId) so saving twice
 * never creates a duplicate row.
 */
export function findExistingBundleId(
  rows: ReadonlyArray<{ id: string; item_type: string; content: unknown }>,
  itemType: BundleItemType,
  sourceId: string
): string | null {
  for (const row of rows) {
    if (row.item_type !== itemType) continue;
    if (!row.content || typeof row.content !== "object") continue;
    const maybeSource = (row.content as { sourceId?: unknown }).sourceId;
    if (maybeSource === sourceId) return row.id;
  }
  return null;
}

/**
 * Computes the destination link when a student clicks "Open" on a saved bundle.
 */
export function getBundleOpenHref(
  itemType: BundleItemType,
  documentId: string | null,
  content: unknown
): string {
  const obj =
    content && typeof content === "object"
      ? (content as Record<string, unknown>)
      : {};
  const sourceId = typeof obj.sourceId === "string" ? obj.sourceId : "";

  switch (itemType) {
    case "lesson":
      return sourceId
        ? `/studio/${encodeURIComponent(sourceId)}`
        : documentId
          ? `/studio/${encodeURIComponent(documentId)}`
          : "/dashboard";
    case "diagram":
      return sourceId
        ? `/explorer/${encodeURIComponent(sourceId)}`
        : "/explorer";
    case "concept":
      return "/concept-bridge";
    case "note": {
      const targetDoc =
        (typeof obj.documentId === "string" && obj.documentId) || documentId;
      return targetDoc
        ? `/tutor?documentId=${encodeURIComponent(targetDoc)}`
        : "/tutor";
    }
  }
}

/**
 * Extracts preview storage path for thumbnail rendering (freshly signed on read).
 */
export function getBundlePreviewImagePath(
  itemType: BundleItemType,
  content: unknown
): string | null {
  if (!content || typeof content !== "object") return null;
  const obj = content as Record<string, unknown>;
  if (itemType === "diagram") {
    return sanitizeStoragePath(obj.imagePath);
  }
  if (itemType === "lesson" && Array.isArray(obj.pageImagePaths)) {
    return sanitizeStoragePath(obj.pageImagePaths[0]);
  }
  return null;
}

/**
 * Extracts optional audio storage path for concept bridge bundles.
 */
export function getBundleAudioPath(
  itemType: BundleItemType,
  content: unknown
): string | null {
  if (itemType !== "concept" || !content || typeof content !== "object") {
    return null;
  }
  return sanitizeStoragePath((content as Record<string, unknown>).audioPath);
}

/**
 * Produces a short plain-text summary for bundle cards and preview panels.
 */
export function getBundleSummary(
  itemType: BundleItemType,
  content: unknown
): string {
  if (!content || typeof content !== "object") return "";
  const obj = content as Record<string, unknown>;

  if (itemType === "lesson") {
    const preview = typeof obj.previewText === "string" ? obj.previewText : "";
    const pages = typeof obj.pageCount === "number" ? obj.pageCount : 0;
    return preview || `${pages} ${pages === 1 ? "page" : "pages"} extracted.`;
  }
  if (itemType === "diagram") {
    return typeof obj.description === "string" ? obj.description : "";
  }
  if (itemType === "concept") {
    return typeof obj.simpleEnglish === "string"
      ? obj.simpleEnglish
      : typeof obj.localized === "string"
        ? obj.localized
        : "";
  }
  // note
  const fromDoc = obj.fromDocument as { explanation?: unknown } | null | undefined;
  const gen = obj.generalKnowledge as { explanation?: unknown } | null | undefined;
  if (fromDoc && typeof fromDoc.explanation === "string") {
    return fromDoc.explanation;
  }
  if (gen && typeof gen.explanation === "string") {
    return gen.explanation;
  }
  if (typeof obj.legacySummary === "string") {
    return obj.legacySummary;
  }
  return typeof obj.note === "string" ? obj.note : "";
}
