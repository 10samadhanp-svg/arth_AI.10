import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/api/auth";
import { ApiError, errorResponse } from "@/lib/api/errors";
import {
  BUNDLE_ITEM_TYPES,
  getBundleAudioPath,
  getBundleOpenHref,
  sanitizeStoragePath,
  type BundleItemType,
} from "@/lib/bundles/snapshot";
import { toPublicQuizQuestions, type StoredQuizQuestion } from "@/lib/ai/quiz";
import { createAdminClient } from "@/lib/supabase/admin";

const uuidSchema = z.string().uuid();
const SIGNED_URL_TTL_SECONDS = 300; // Short-lived download link solely to fetch Blob bytes

const storedQuestionSchema = z.object({
  id: z.number().int().positive(),
  text: z.string().min(1),
  options: z.tuple([z.string(), z.string(), z.string(), z.string()]),
  correctChoice: z.number().int().min(0).max(3),
  why: z.string(),
  concept: z.string().optional(),
  pageRef: z.number().int().positive().nullable().optional(),
});

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(_request: Request, context: RouteContext) {
  try {
    const { supabase, user } = await requireUser();
    const { id } = await context.params;
    if (!uuidSchema.safeParse(id).success) {
      throw new ApiError("NOT_FOUND", "Saved item not found.", false);
    }

    const { data: bundle, error: readErr } = await supabase
      .from("study_bundles")
      .select("id, document_id, item_type, title, subject, content, created_at")
      .eq("id", id)
      .eq("user_id", user.id)
      .maybeSingle();

    if (readErr) {
      console.error("Failed to load bundle for offline download:", readErr);
      throw new ApiError("SERVER", "Could not load saved item.", true);
    }
    if (!bundle) {
      throw new ApiError("NOT_FOUND", "Saved item not found.", false);
    }

    const itemType = (
      BUNDLE_ITEM_TYPES.includes(bundle.item_type as BundleItemType)
        ? bundle.item_type
        : "note"
    ) as BundleItemType;
    const documentId =
      typeof bundle.document_id === "string" ? bundle.document_id : null;
    const content =
      bundle.content && typeof bundle.content === "object"
        ? (bundle.content as Record<string, unknown>)
        : {};

    // Collect storage file paths to sign for one-time Blob download
    const imagePathsToFetch: Array<{ key: string; path: string }> = [];
    if (itemType === "diagram") {
      const p = sanitizeStoragePath(content.imagePath);
      if (p) imagePathsToFetch.push({ key: "diagram", path: p });
    } else if (itemType === "lesson" && Array.isArray(content.pageImagePaths)) {
      content.pageImagePaths.slice(0, 20).forEach((raw, idx) => {
        const p = sanitizeStoragePath(raw);
        if (p) imagePathsToFetch.push({ key: `page-${idx + 1}`, path: p });
      });
    }

    const images: Array<{ key: string; url: string }> = [];
    for (const item of imagePathsToFetch) {
      const { data: signed, error: signErr } = await supabase.storage
        .from("documents")
        .createSignedUrl(item.path, SIGNED_URL_TTL_SECONDS);
      if (signErr || !signed?.signedUrl) {
        throw new ApiError(
          "SERVER",
          `Could not prepare offline image (${item.key}). Please try again.`,
          true
        );
      }
      images.push({ key: item.key, url: signed.signedUrl });
    }

    let audio: { url: string } | null = null;
    const audioPath = getBundleAudioPath(itemType, content);
    if (audioPath) {
      const { data: signedAudio } = await supabase.storage
        .from("documents")
        .createSignedUrl(audioPath, SIGNED_URL_TTL_SECONDS);
      if (signedAudio?.signedUrl) {
        audio = { url: signedAudio.signedUrl };
      }
    }

    // Load full diagram analysis JSON when downloading a diagram bundle
    let diagramAnalysis: unknown = null;
    if (itemType === "diagram" && typeof content.sourceId === "string") {
      const { data: diag } = await supabase
        .from("diagrams")
        .select("analysis")
        .eq("id", content.sourceId)
        .eq("user_id", user.id)
        .maybeSingle();
      if (diag?.analysis) {
        diagramAnalysis = diag.analysis;
      }
    }

    // Load practice quiz questions ONLY (strictly NO answer key)
    let practiceQuizzes: Array<{
      id: string;
      topic: string;
      language: string;
      questions: ReturnType<typeof toPublicQuizQuestions>;
    }> = [];

    if (documentId) {
      const admin = createAdminClient();
      const { data: quizRows } = await admin
        .from("quizzes")
        .select("id, topic, language, questions")
        .eq("document_id", documentId)
        .eq("user_id", user.id)
        .limit(5);

      practiceQuizzes = (quizRows ?? [])
        .map((q) => {
          const parsed = z.array(storedQuestionSchema).safeParse(q.questions);
          if (!parsed.success || parsed.data.length === 0) return null;
          const stored: StoredQuizQuestion[] = parsed.data;
          return {
            id: q.id as string,
            topic: (q.topic as string) || "Practice Quiz",
            language: (q.language as string) || "en",
            // Strictly strip correctChoice, why, concept, pageRef
            questions: toPublicQuizQuestions(stored),
          };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null);
    }

    return NextResponse.json({
      userId: user.id,
      bundle: {
        id: bundle.id as string,
        documentId,
        itemType,
        title: (bundle.title as string) || "Saved item",
        subject: (bundle.subject as string) || "Computer Engineering",
        content,
        openHref: getBundleOpenHref(itemType, documentId, content),
        createdAt: (bundle.created_at as string) || new Date().toISOString(),
      },
      diagramAnalysis,
      practiceQuizzes,
      files: {
        images,
        audio,
      },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
