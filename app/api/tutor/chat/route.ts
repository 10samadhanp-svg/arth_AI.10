import { NextResponse } from "next/server";
import { requireUser } from "@/lib/api/auth";
import { ApiError, errorResponse } from "@/lib/api/errors";
import { TUTOR_DAILY_LIMIT, bumpDailyUsage, checkDailyQuotaAvailable } from "@/lib/api/quota";
import { parseJson } from "@/lib/api/validate";
import {
  generateTutorAnswer,
  type TutorHistoryEntry,
} from "@/lib/ai/gemini";
import {
  getLatestWrongAnswers,
  type QuizWrongAnswerRecord,
} from "@/lib/ai/quiz";
import { retrieveDocumentContext } from "@/lib/ai/retrieval";
import { tutorChatRequestSchema } from "@/lib/ai/schemas";
import { redactPii } from "@/lib/doubts/privacy";
import { pickNextCoachAction } from "@/lib/learning/coach";
import { summarizeTopicStatuses, type TopicAttemptSnapshot } from "@/lib/learning/topics";
import { createAdminClient } from "@/lib/supabase/admin";

function stripPageTags(text: string): string {
  return text.replace(/\[\s*Page\s+\d+(?:\s*,\s*\d+)*\s*\]/gi, "").replace(/\s{2,}/g, " ").trim();
}

function cleanGeneralKnowledge<
  T extends {
    explanation: string;
    steps: string[];
    example: string | null;
    takeaway: string | null;
  } | null,
>(part: T): T {
  if (!part) return part;
  return {
    ...part,
    explanation: stripPageTags(part.explanation),
    steps: part.steps.map(stripPageTags).filter(Boolean),
    example: part.example ? stripPageTags(part.example) : null,
    takeaway: part.takeaway ? stripPageTags(part.takeaway) : null,
  };
}

function extractMessageText(role: string, content: unknown): string {
  if (typeof content === "string") return content;
  if (!content || typeof content !== "object") return "";
  const obj = content as {
    text?: string;
    message?: string;
    sections?: Array<{ heading?: string; body?: string }>;
    fromDocument?: { explanation?: string | null } | null;
    generalKnowledge?: { explanation?: string | null } | null;
  };
  if (role === "user") {
    return typeof obj.text === "string"
      ? obj.text
      : typeof obj.message === "string"
        ? obj.message
        : "";
  }
  const newParts = [
    obj.fromDocument?.explanation,
    obj.generalKnowledge?.explanation,
  ].filter((s): s is string => typeof s === "string" && s.trim().length > 0);
  if (newParts.length > 0) {
    return newParts.join(" ").slice(0, 600);
  }
  if (Array.isArray(obj.sections)) {
    return obj.sections
      .map((s) => [s.heading, s.body].filter(Boolean).join(": "))
      .join(" ")
      .slice(0, 600);
  }
  return typeof obj.text === "string" ? obj.text : "";
}

export async function POST(request: Request) {
  try {
    const tTotalStart = performance.now();
    const { supabase, user } = await requireUser();
    const body = await parseJson(request, tutorChatRequestSchema);

    // Parallelize independent ownership & context lookups to cut sequential DB latency.
    const tDbStart = performance.now();
    const admin = createAdminClient();
    const [docRes, pagesRes, profileRes, quizListRes] = await Promise.all([
      supabase
        .from("documents")
        .select("id, title")
        .eq("id", body.documentId)
        .eq("user_id", user.id)
        .maybeSingle(),
      supabase
        .from("document_pages")
        .select("page_number, text")
        .eq("document_id", body.documentId)
        .eq("user_id", user.id)
        .order("page_number", { ascending: true }),
      supabase
        .from("profiles")
        .select("share_doubts")
        .eq("id", user.id)
        .maybeSingle(),
      admin
        .from("quizzes")
        .select("topic, questions, results, created_at")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(20),
    ]);

    const { data: doc, error: docError } = docRes;
    if (docError) {
      console.error("Failed to verify document ownership:", docError);
      throw new ApiError("SERVER", "Could not load document.", true);
    }
    if (!doc) {
      throw new ApiError("NOT_FOUND", "Document not found.", false);
    }

    const { data: pageRows, error: pagesError } = pagesRes;
    if (pagesError) {
      console.error("Failed to read document pages:", pagesError);
      throw new ApiError("SERVER", "Could not read document pages.", true);
    }

    // Load wrong quiz answers directly from the owned quiz on the server (never trust the browser)
    let weakAnswers: QuizWrongAnswerRecord[] = [];
    if (body.quizId) {
      const admin = createAdminClient();
      const { data: quiz, error: quizErr } = await admin
        .from("quizzes")
        .select("id, document_id, results")
        .eq("id", body.quizId)
        .eq("user_id", user.id)
        .maybeSingle();

      if (quizErr) {
        console.error("Failed to load quiz for tutor review:", quizErr);
        throw new ApiError("SERVER", "Could not load quiz review.", true);
      }
      if (!quiz) {
        throw new ApiError("NOT_FOUND", "Quiz not found.", false);
      }
      weakAnswers = getLatestWrongAnswers(quiz.results);
    }

    // Load or create conversation
    let conversationId = body.conversationId ?? null;
    let history: TutorHistoryEntry[] = [];

    if (conversationId) {
      const { data: conv } = await supabase
        .from("conversations")
        .select("id")
        .eq("id", conversationId)
        .eq("user_id", user.id)
        .maybeSingle();

      if (!conv) {
        throw new ApiError("NOT_FOUND", "Conversation not found.", false);
      }

      const { data: pastRows } = await supabase
        .from("messages")
        .select("role, content, created_at")
        .eq("conversation_id", conversationId)
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(6);

      history = (pastRows ?? [])
        .reverse()
        .map((row): TutorHistoryEntry => {
          const r: "user" | "assistant" =
            row.role === "assistant" ? "assistant" : "user";
          return {
            role: r,
            text: extractMessageText(r, row.content),
          };
        })
        .filter((h) => h.text.trim().length > 0);
    } else {
      const title = (body.topic?.trim() || body.message).slice(0, 80);
      const { data: created, error: convErr } = await supabase
        .from("conversations")
        .insert({
          user_id: user.id,
          document_id: body.documentId,
          title,
          language: body.language,
        })
        .select("id")
        .single();

      if (convErr || !created) {
        console.error("Failed to create conversation:", convErr);
        throw new ApiError("SERVER", "Could not start conversation.", true);
      }
      conversationId = created.id as string;
    }

    const pages = (pageRows ?? []).map((p) => ({
      pageNumber: p.page_number as number,
      text: (p.text as string) ?? "",
    }));
    const validPageNumbers = new Set(pages.map((p) => p.pageNumber));
    const weakTerms = weakAnswers.map((w) => w.concept).join(" ");
    const recentTerms = [
      history.map((h) => h.text).join(" "),
      weakTerms,
    ]
      .filter(Boolean)
      .join(" ")
      .slice(-400);

    const retrieved = retrieveDocumentContext({
      pages,
      message: body.message,
      topic: body.topic,
      recentTerms,
    });

    // Include saved diagram analysis when diagramId is passed (server verifies ownership)
    // OR fall back to latest diagram for the document in diagram mode.
    let diagramJson: string | null = null;
    let ownedDiagramId: string | null = null;
    if (body.diagramId) {
      const { data: diagramRow, error: diagErr } = await supabase
        .from("diagrams")
        .select("id, document_id, page_number, title, analysis")
        .eq("id", body.diagramId)
        .eq("user_id", user.id)
        .maybeSingle();

      if (diagErr) {
        console.error("Failed to verify diagram ownership:", diagErr);
        throw new ApiError("SERVER", "Could not load diagram context.", true);
      }
      if (!diagramRow) {
        throw new ApiError("NOT_FOUND", "Diagram not found.", false);
      }
      ownedDiagramId = diagramRow.id as string;

      const rawAnalysis = diagramRow.analysis as {
        description?: string;
        components?: Array<{
          id: string;
          name: string;
          kind?: string;
          explanation?: string;
          confidence?: string;
        }>;
        connections?: Array<{
          from: string;
          to: string;
          label?: string;
          direction?: string;
        }>;
      } | null;

      const selectedId = body.selectedComponentId?.trim() || null;
      const focusedComponent = selectedId
        ? rawAnalysis?.components?.find((c) => c.id === selectedId) ?? null
        : null;
      const focusedConnections = selectedId
        ? (rawAnalysis?.connections ?? []).filter(
            (c) => c.from === selectedId || c.to === selectedId
          )
        : [];

      diagramJson = JSON.stringify({
        diagramId: diagramRow.id,
        pageNumber: diagramRow.page_number,
        title: diagramRow.title,
        selectedComponent: focusedComponent,
        selectedComponentConnections: focusedConnections,
        analysis: rawAnalysis,
      });
    } else if (body.mode === "diagram") {
      const { data: diagrams } = await supabase
        .from("diagrams")
        .select("page_number, title, analysis")
        .eq("document_id", body.documentId)
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(1);

      if (diagrams && diagrams[0]?.analysis) {
        diagramJson = JSON.stringify({
          pageNumber: diagrams[0].page_number,
          title: diagrams[0].title,
          analysis: diagrams[0].analysis,
        });
      }
    }

    const tDbMs = Math.round(performance.now() - tDbStart);

    // Check 40 messages/day BEFORE calling Gemini so failed calls never charge quota
    await checkDailyQuotaAvailable({
      userId: user.id,
      kind: "tutor_chat",
      limit: TUTOR_DAILY_LIMIT,
    });

    const tAi = performance.now();
    const aiResult = await generateTutorAnswer({
      message: body.message,
      topic: body.topic,
      language: body.language,
      level: body.level,
      mode: body.mode,
      contextText: retrieved.contextText,
      diagramJson,
      history,
      weakAnswers,
    });
    const aiMs = Math.round(performance.now() - tAi);

    if (!aiResult.ok) {
      if (aiResult.code === "AI_QUOTA") {
        throw new ApiError("AI_QUOTA", aiResult.message, false);
      }
      if (aiResult.code === "NOT_CONFIGURED") {
        throw new ApiError("SERVER", aiResult.message, false);
      }
      throw new ApiError("AI_BAD_OUTPUT", aiResult.message, true);
    }

    // Increment daily quota ONLY after a valid tutor answer succeeds
    await bumpDailyUsage({
      userId: user.id,
      kind: "tutor_chat",
      limit: TUTOR_DAILY_LIMIT,
    });

    const cleanPageRefs = aiResult.data.foundInDocument
      ? Array.from(
          new Set(aiResult.data.pageRefs.filter((n) => validPageNumbers.has(n)))
        ).sort((a, b) => a - b)
      : [];

    const fromDocument = aiResult.data.foundInDocument
      ? aiResult.data.fromDocument
      : null;
    const generalKnowledge = cleanGeneralKnowledge(
      aiResult.data.generalKnowledge
    );

    const answerPayload = {
      fromDocument,
      generalKnowledge,
      note: aiResult.data.note,
      practiceQuestion: aiResult.data.practiceQuestion,
    };

    // Save student question and tutor answer
    await supabase.from("messages").insert({
      conversation_id: conversationId,
      user_id: user.id,
      role: "user",
      content: { text: body.message },
      page_refs: [],
    });

    const { data: savedMsg, error: msgError } = await supabase
      .from("messages")
      .insert({
        conversation_id: conversationId,
        user_id: user.id,
        role: "assistant",
        content: {
          ...answerPayload,
          foundInDocument: aiResult.data.foundInDocument,
        },
        page_refs: cleanPageRefs,
      })
      .select("id")
      .single();

    if (msgError) {
      console.error("Failed to save tutor message:", msgError);
    }

    // Save anonymized doubt ONLY if the student explicitly opted in on the server
    try {
      if (profileRes.data?.share_doubts === true) {
        const redacted = redactPii(body.message).slice(0, 1000);
        if (redacted.length >= 2) {
          const admin = createAdminClient();
          await admin.from("student_doubts").insert({
            user_id: user.id,
            topic: (body.topic?.trim() || (doc.title as string) || "General").slice(
              0,
              120
            ),
            question: redacted,
            language: body.language,
            cluster_id: null,
            is_demo: false,
          });
        }
      }
    } catch (doubtErr) {
      console.warn("Could not save opted-in doubt:", doubtErr);
    }

    // Study coach: pick at most ONE verified next action (never auto-executed).
    let suggestedAction = null;
    try {
      if (!ownedDiagramId) {
        const { data: docDiagram } = await supabase
          .from("diagrams")
          .select("id")
          .eq("document_id", body.documentId)
          .eq("user_id", user.id)
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle();
        if (docDiagram?.id) {
          ownedDiagramId = docDiagram.id as string;
        }
      }

      const quizRows = quizListRes.data;

      const snapshots: TopicAttemptSnapshot[] = [];
      for (const row of quizRows ?? []) {
        const t = ((row.topic as string | null) ?? "General").trim();
        const total = Array.isArray(row.questions) ? row.questions.length : 5;
        const results = Array.isArray(row.results) ? row.results : [];
        for (const entry of results) {
          const e = entry as {
            time?: unknown;
            score?: unknown;
            total?: unknown;
            wrong?: Array<{ concept?: unknown }>;
          };
          snapshots.push({
            topic: t,
            timeIso:
              typeof e.time === "string"
                ? e.time
                : ((row.created_at as string) ?? new Date().toISOString()),
            score: typeof e.score === "number" ? e.score : 0,
            total: typeof e.total === "number" && e.total > 0 ? e.total : total,
            wrongConcepts: Array.isArray(e.wrong)
              ? e.wrong
                  .map((w) => (typeof w?.concept === "string" ? w.concept : ""))
                  .filter(Boolean)
              : [],
          });
        }
      }
      const statuses = summarizeTopicStatuses(snapshots);
      const weakTopics = statuses
        .filter((s) => s.status === "weak")
        .map((s) => s.topic);
      const dueRevisions = statuses
        .filter((s) => s.revisionDue)
        .map((s) => s.topic);

      suggestedAction = pickNextCoachAction({
        documentId: body.documentId,
        topic: body.topic ?? null,
        ownedDiagramId,
        savedMessageId: (savedMsg?.id as string | undefined) ?? null,
        weakTopics,
        dueRevisions,
        foundInDocument: aiResult.data.foundInDocument,
      });
    } catch (coachErr) {
      console.warn("Could not compute coach suggestion:", coachErr);
    }

    const totalMs = Math.round(performance.now() - tTotalStart);
    return NextResponse.json(
      {
        conversationId,
        messageId: (savedMsg?.id as string | undefined) ?? null,
        answer: answerPayload,
        fromDocument,
        generalKnowledge,
        pageRefs: cleanPageRefs,
        foundInDocument: aiResult.data.foundInDocument,
        suggestedAction,
      },
      {
        headers: {
          "Server-Timing": `db;dur=${tDbMs}, ai;dur=${aiMs}, total;dur=${totalMs}`,
          "Cache-Control": "no-store",
        },
      }
    );
  } catch (error) {
    return errorResponse(error);
  }
}
