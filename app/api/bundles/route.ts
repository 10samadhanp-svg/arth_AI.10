import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/api/auth";
import { ApiError, errorResponse } from "@/lib/api/errors";
import { parseJson } from "@/lib/api/validate";
import {
  BUNDLE_ITEM_TYPES,
  findExistingBundleId,
  getBundleAudioPath,
  getBundleOpenHref,
  getBundlePreviewImagePath,
  sanitizeStoragePath,
  type BundleItemType,
  type BundleSnapshot,
} from "@/lib/bundles/snapshot";

const createBundleSchema = z.union([
  z.object({
    itemType: z.literal("note"),
    mode: z.literal("quick"),
    title: z.string().trim().min(1, "Please enter a note title.").max(160),
    body: z.string().trim().min(1, "Please write your note.").max(4000),
    subject: z.string().trim().max(120).optional().default("Quick Notes"),
    tags: z.array(z.string().trim().min(1).max(32)).max(8).optional(),
  }),
  z.object({
    itemType: z.enum(BUNDLE_ITEM_TYPES),
    sourceId: z.string().uuid("Invalid source ID."),
    title: z.string().trim().max(160).optional(),
  }),
]);

const SIGNED_URL_TTL_SECONDS = 3600;

export async function GET() {
  try {
    const { supabase, user } = await requireUser();

    const { data: rows, error } = await supabase
      .from("study_bundles")
      .select("id, document_id, item_type, title, subject, content, created_at")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false });

    if (error) {
      console.error("Failed to load study bundles:", error);
      throw new ApiError("SERVER", "Could not load saved library items.", true);
    }

    const bundles = await Promise.all(
      (rows ?? []).map(async (row) => {
        const itemType = (
          BUNDLE_ITEM_TYPES.includes(row.item_type as BundleItemType)
            ? row.item_type
            : "note"
        ) as BundleItemType;
        const documentId =
          typeof row.document_id === "string" ? row.document_id : null;

        let previewImageUrl: string | null = null;
        const imagePath = getBundlePreviewImagePath(itemType, row.content);
        if (imagePath) {
          const { data: signed } = await supabase.storage
            .from("documents")
            .createSignedUrl(imagePath, SIGNED_URL_TTL_SECONDS);
          previewImageUrl = signed?.signedUrl ?? null;
        }

        let audioUrl: string | null = null;
        const audioPath = getBundleAudioPath(itemType, row.content);
        if (audioPath) {
          const { data: signedAudio } = await supabase.storage
            .from("documents")
            .createSignedUrl(audioPath, SIGNED_URL_TTL_SECONDS);
          audioUrl = signedAudio?.signedUrl ?? null;
        }

        return {
          id: row.id as string,
          documentId,
          itemType,
          title: (row.title as string) || "Saved item",
          subject: (row.subject as string) || "Computer Engineering",
          content: row.content,
          previewImageUrl,
          audioUrl,
          openHref: getBundleOpenHref(itemType, documentId, row.content),
          createdAt: (row.created_at as string) || new Date().toISOString(),
        };
      })
    );

    return NextResponse.json({ bundles });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const { supabase, user } = await requireUser();
    const body = await parseJson(request, createBundleSchema);

    // Freeform Quick Note (stored in existing study_bundles with item_type = 'note')
    if ("mode" in body && body.mode === "quick") {
      const noteId = crypto.randomUUID();
      const content = {
        sourceId: noteId,
        conversationId: "",
        documentId: "",
        language: "en",
        foundInDocument: false,
        pageRefs: [],
        fromDocument: null,
        generalKnowledge: null,
        legacySummary: body.body.slice(0, 600),
        note: body.body,
        practiceQuestion: null,
        quickNote: true,
        tags: body.tags ?? [],
      };

      const { data: created, error: insertError } = await supabase
        .from("study_bundles")
        .insert({
          user_id: user.id,
          document_id: null,
          item_type: "note",
          title: body.title.slice(0, 160),
          subject: (body.subject || "Quick Notes").slice(0, 120),
          content,
        })
        .select("id, title, subject, content, created_at")
        .single();

      if (insertError || !created) {
        console.error("Failed to create quick note:", insertError);
        throw new ApiError("SERVER", "Could not save quick note.", true);
      }

      return NextResponse.json(
        {
          bundleId: created.id as string,
          note: {
            id: created.id as string,
            title: created.title as string,
            subject: created.subject as string,
            content: created.content,
            createdAt: created.created_at as string,
          },
        },
        { status: 201 }
      );
    }

    if (!("sourceId" in body)) {
      throw new ApiError("VALIDATION", "Missing sourceId for saved bundle.", false);
    }

    // Prevent saving the same item twice for the same user
    const { data: existingRows } = await supabase
      .from("study_bundles")
      .select("id, item_type, content")
      .eq("user_id", user.id)
      .eq("item_type", body.itemType);

    const existingId = findExistingBundleId(
      existingRows ?? [],
      body.itemType,
      body.sourceId
    );
    if (existingId) {
      return NextResponse.json({
        bundleId: existingId,
        alreadySaved: true,
      });
    }

    let documentId: string | null = null;
    let title = body.title?.trim() ?? "";
    let subject = "Computer Engineering";
    let snapshot: BundleSnapshot;

    if (body.itemType === "lesson") {
      const { data: doc, error: docErr } = await supabase
        .from("documents")
        .select("id, title, subject, file_type, page_count")
        .eq("id", body.sourceId)
        .eq("user_id", user.id)
        .maybeSingle();

      if (docErr) {
        console.error("Failed to verify lesson document:", docErr);
        throw new ApiError("SERVER", "Could not load document.", true);
      }
      if (!doc) {
        throw new ApiError("NOT_FOUND", "Document not found.", false);
      }

      const { data: pages } = await supabase
        .from("document_pages")
        .select("page_number, text, image_path")
        .eq("document_id", doc.id)
        .eq("user_id", user.id)
        .order("page_number", { ascending: true })
        .limit(20);

      const pageImagePaths = (pages ?? [])
        .map((p) => sanitizeStoragePath(p.image_path))
        .filter((p): p is string => p !== null);

      const firstText = (pages ?? [])
        .map((p) => (typeof p.text === "string" ? p.text.trim() : ""))
        .find((t) => t.length > 0);

      documentId = doc.id as string;
      title = title || (doc.title as string) || "Saved Lesson";
      subject = (doc.subject as string) || subject;
      snapshot = {
        sourceId: doc.id as string,
        title,
        subject,
        fileType: (doc.file_type as string) || "pdf",
        pageCount: typeof doc.page_count === "number" ? doc.page_count : 0,
        previewText: (firstText ?? "").slice(0, 320),
        pageImagePaths,
      };
    } else if (body.itemType === "diagram") {
      const { data: diagram, error: diagErr } = await supabase
        .from("diagrams")
        .select("id, document_id, page_number, title, analysis, model")
        .eq("id", body.sourceId)
        .eq("user_id", user.id)
        .maybeSingle();

      if (diagErr) {
        console.error("Failed to verify diagram ownership:", diagErr);
        throw new ApiError("SERVER", "Could not load diagram.", true);
      }
      if (!diagram) {
        throw new ApiError("NOT_FOUND", "Diagram not found.", false);
      }

      const [{ data: doc }, { data: page }] = await Promise.all([
        supabase
          .from("documents")
          .select("subject")
          .eq("id", diagram.document_id)
          .eq("user_id", user.id)
          .maybeSingle(),
        supabase
          .from("document_pages")
          .select("image_path")
          .eq("document_id", diagram.document_id)
          .eq("page_number", diagram.page_number)
          .eq("user_id", user.id)
          .maybeSingle(),
      ]);

      const analysis =
        diagram.analysis && typeof diagram.analysis === "object"
          ? (diagram.analysis as {
              description?: unknown;
              components?: Array<{ name?: unknown }>;
            })
          : {};
      const componentNames = Array.isArray(analysis.components)
        ? analysis.components
            .map((c) => (typeof c.name === "string" ? c.name.trim() : ""))
            .filter(Boolean)
            .slice(0, 12)
        : [];

      documentId = diagram.document_id as string;
      title = title || (diagram.title as string) || `Diagram (Page ${diagram.page_number})`;
      subject = (doc?.subject as string) || subject;
      snapshot = {
        sourceId: diagram.id as string,
        documentId,
        pageNumber: diagram.page_number as number,
        title,
        description:
          typeof analysis.description === "string"
            ? analysis.description.slice(0, 600)
            : "",
        componentCount: Array.isArray(analysis.components)
          ? analysis.components.length
          : 0,
        componentNames,
        imagePath: sanitizeStoragePath(page?.image_path),
        model: typeof diagram.model === "string" ? diagram.model : null,
      };
    } else if (body.itemType === "concept") {
      const { data: exp, error: expErr } = await supabase
        .from("explanations")
        .select("id, document_id, concept, language, level, content, audio_path")
        .eq("id", body.sourceId)
        .eq("user_id", user.id)
        .maybeSingle();

      if (expErr) {
        console.error("Failed to verify explanation ownership:", expErr);
        throw new ApiError("SERVER", "Could not load explanation.", true);
      }
      if (!exp) {
        throw new ApiError("NOT_FOUND", "Explanation not found.", false);
      }

      if (typeof exp.document_id === "string" && exp.document_id) {
        documentId = exp.document_id;
        const { data: doc } = await supabase
          .from("documents")
          .select("subject")
          .eq("id", documentId)
          .eq("user_id", user.id)
          .maybeSingle();
        if (doc?.subject) subject = doc.subject as string;
      }

      const content =
        exp.content && typeof exp.content === "object"
          ? (exp.content as Record<string, unknown>)
          : {};

      const terms = Array.isArray(content.terms)
        ? content.terms
            .filter(
              (t): t is { term: string; meaning: string } =>
                Boolean(t) &&
                typeof t === "object" &&
                typeof (t as { term?: unknown }).term === "string" &&
                typeof (t as { meaning?: unknown }).meaning === "string"
            )
            .slice(0, 8)
        : [];

      const pageRefs = Array.isArray(content.pageRefs)
        ? content.pageRefs.filter(
            (n): n is number => typeof n === "number" && Number.isInteger(n)
          )
        : [];

      title = title || (exp.concept as string) || "Concept Bridge";
      snapshot = {
        sourceId: exp.id as string,
        documentId,
        concept: (exp.concept as string) || title,
        language: (exp.language as string) || "en",
        level: (exp.level as string) || "simple",
        original:
          typeof content.original === "string" ? content.original : null,
        simpleEnglish:
          typeof content.simpleEnglish === "string"
            ? content.simpleEnglish
            : "",
        localized:
          typeof content.localized === "string" ? content.localized : "",
        terms,
        analogy: typeof content.analogy === "string" ? content.analogy : "",
        takeaway: typeof content.takeaway === "string" ? content.takeaway : "",
        pageRefs,
        audioPath: sanitizeStoragePath(exp.audio_path),
      };
    } else {
      // note: saved AI Tutor assistant answer (never a quiz)
      const { data: msg, error: msgErr } = await supabase
        .from("messages")
        .select("id, conversation_id, role, content, page_refs")
        .eq("id", body.sourceId)
        .eq("user_id", user.id)
        .maybeSingle();

      if (msgErr) {
        console.error("Failed to verify message ownership:", msgErr);
        throw new ApiError("SERVER", "Could not load tutor note.", true);
      }
      if (!msg || msg.role !== "assistant") {
        throw new ApiError("NOT_FOUND", "Tutor answer not found.", false);
      }

      const { data: conv } = await supabase
        .from("conversations")
        .select("id, document_id, title, language")
        .eq("id", msg.conversation_id)
        .eq("user_id", user.id)
        .maybeSingle();

      if (!conv || !conv.document_id) {
        throw new ApiError("NOT_FOUND", "Conversation not found.", false);
      }

      const { data: doc } = await supabase
        .from("documents")
        .select("subject")
        .eq("id", conv.document_id)
        .eq("user_id", user.id)
        .maybeSingle();
      if (doc?.subject) subject = doc.subject as string;

      const content =
        msg.content && typeof msg.content === "object"
          ? (msg.content as Record<string, unknown>)
          : {};
      const pageRefs = Array.isArray(msg.page_refs)
        ? msg.page_refs.filter(
            (n): n is number => typeof n === "number" && Number.isInteger(n)
          )
        : [];

      const pickPart = (raw: unknown) => {
        if (!raw || typeof raw !== "object") return null;
        const p = raw as Record<string, unknown>;
        if (typeof p.explanation !== "string") return null;
        return {
          explanation: p.explanation,
          steps: Array.isArray(p.steps)
            ? p.steps.filter((s): s is string => typeof s === "string")
            : [],
          example: typeof p.example === "string" ? p.example : null,
          takeaway: typeof p.takeaway === "string" ? p.takeaway : null,
        };
      };

      const legacySummary = Array.isArray(content.sections)
        ? content.sections
            .map((s) =>
              s && typeof s === "object"
                ? [
                    (s as { heading?: unknown }).heading,
                    (s as { body?: unknown }).body,
                  ]
                    .filter((v): v is string => typeof v === "string")
                    .join(": ")
                : ""
            )
            .filter(Boolean)
            .join(" ")
            .slice(0, 600)
        : null;

      documentId = conv.document_id as string;
      title = title || (conv.title as string) || "Tutor Note";
      snapshot = {
        sourceId: msg.id as string,
        conversationId: conv.id as string,
        documentId,
        language: (conv.language as string) || "en",
        foundInDocument: Boolean(content.foundInDocument),
        pageRefs,
        fromDocument: pickPart(content.fromDocument),
        generalKnowledge: pickPart(content.generalKnowledge),
        legacySummary,
        note: typeof content.note === "string" ? content.note : null,
        practiceQuestion:
          typeof content.practiceQuestion === "string"
            ? content.practiceQuestion
            : null,
      };
    }

    const { data: created, error: insertError } = await supabase
      .from("study_bundles")
      .insert({
        user_id: user.id,
        document_id: documentId,
        item_type: body.itemType,
        title: title.slice(0, 160),
        subject: subject.slice(0, 120),
        content: snapshot,
      })
      .select("id")
      .single();

    if (insertError || !created) {
      console.error("Failed to save study bundle:", insertError);
      throw new ApiError(
        "SERVER",
        "Could not save this item to your library.",
        true
      );
    }

    return NextResponse.json({
      bundleId: created.id as string,
      alreadySaved: false,
    });
  } catch (error) {
    return errorResponse(error);
  }
}
