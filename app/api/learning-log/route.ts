import { NextResponse } from "next/server";
import { requireUser } from "@/lib/api/auth";
import { ApiError, errorResponse } from "@/lib/api/errors";
import {
  INDIA_TZ,
  summarizeTopicStatuses,
  toIstDateKey,
  type TopicAttemptSnapshot,
} from "@/lib/learning/topics";
import {
  MONTH_KEY_REGEX,
  createEmptyDay,
  formatIstTime,
  getIstMonthUtcRange,
  toIstMonthKey,
  type CalendarDayData,
} from "@/lib/learning/calendar";
import { createAdminClient } from "@/lib/supabase/admin";

interface StoredAttemptEntry {
  time?: unknown;
  score?: unknown;
  total?: unknown;
  wrong?: Array<{ concept?: unknown }>;
}

export async function GET(request: Request) {
  try {
    const { supabase, user } = await requireUser();
    const { searchParams } = new URL(request.url);
    const todayIst = toIstDateKey(new Date());
    const rawMonth = searchParams.get("month")?.trim() ?? "";
    const month = MONTH_KEY_REGEX.test(rawMonth)
      ? rawMonth
      : toIstMonthKey(new Date());

    const { startUtcIso, endUtcIso } = getIstMonthUtcRange(month);
    const startMs = new Date(startUtcIso).getTime();
    const endMs = new Date(endUtcIso).getTime();

    const admin = createAdminClient();

    // Load month-bounded studied records + quiz history (for revision calculation) in parallel.
    const [
      { data: quizRows, error: qErr },
      { data: convRows },
      { data: expRows },
      { data: diagRows },
      { data: logRows, error: logErr },
    ] = await Promise.all([
      admin
        .from("quizzes")
        .select("id, document_id, topic, questions, results, created_at")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(200),
      supabase
        .from("conversations")
        .select("id, document_id, title, created_at")
        .eq("user_id", user.id)
        .gte("created_at", startUtcIso)
        .lt("created_at", endUtcIso)
        .order("created_at", { ascending: true })
        .limit(200),
      supabase
        .from("explanations")
        .select("id, document_id, concept, created_at")
        .eq("user_id", user.id)
        .gte("created_at", startUtcIso)
        .lt("created_at", endUtcIso)
        .order("created_at", { ascending: true })
        .limit(200),
      supabase
        .from("diagrams")
        .select("id, document_id, title, created_at")
        .eq("user_id", user.id)
        .gte("created_at", startUtcIso)
        .lt("created_at", endUtcIso)
        .order("created_at", { ascending: true })
        .limit(200),
      admin
        .from("learning_log")
        .select("id, document_id, event_type, topic, source, source_id, score, total, occurred_at")
        .eq("user_id", user.id)
        .gte("occurred_at", startUtcIso)
        .lt("occurred_at", endUtcIso)
        .order("occurred_at", { ascending: true })
        .limit(300),
    ]);

    if (qErr) {
      console.error("Failed to load learning log quizzes:", qErr);
      throw new ApiError("SERVER", "Could not load your Learning Log.", true);
    }

    const days: Record<string, CalendarDayData> = {};
    const ensureDay = (dateKey: string): CalendarDayData => {
      if (!days[dateKey]) days[dateKey] = createEmptyDay(dateKey);
      return days[dateKey];
    };

    const studiedSeen = new Set<string>();
    const quizSeen = new Set<string>();
    const allAttempts: Array<TopicAttemptSnapshot & { documentId: string | null }> = [];

    const addStudied = (entry: {
      dateKey: string;
      topic: string;
      source: "tutor" | "concept" | "diagram" | "quiz" | "log";
      documentId: string | null;
      sourceId: string | null;
      timeIso: string;
    }) => {
      const cleanTopic = entry.topic.trim() || "General";
      const dedupe = `${entry.dateKey}|${entry.source}|${cleanTopic.toLowerCase()}`;
      if (studiedSeen.has(dedupe)) return;
      studiedSeen.add(dedupe);
      ensureDay(entry.dateKey).studiedTopics.push({
        topic: cleanTopic,
        source: entry.source,
        documentId: entry.documentId,
        sourceId: entry.sourceId,
        timeIso: entry.timeIso,
        timeIstLabel: formatIstTime(entry.timeIso),
      });
    };

    // 1. Real quiz attempts (filtered strictly to visible IST month for display; all used for revisions)
    for (const row of quizRows ?? []) {
      const quizId = row.id as string;
      const topic = ((row.topic as string | null) ?? "General").trim() || "General";
      const documentId = (row.document_id as string | null) ?? null;
      const totalFallback = Array.isArray(row.questions) ? row.questions.length : 5;
      const rawResults = Array.isArray(row.results)
        ? (row.results as StoredAttemptEntry[])
        : [];

      for (const entry of rawResults) {
        const timeIso =
          typeof entry.time === "string"
            ? entry.time
            : (row.created_at as string);
        const score = typeof entry.score === "number" ? entry.score : 0;
        const total =
          typeof entry.total === "number" && entry.total > 0
            ? entry.total
            : totalFallback;
        const wrongConcepts = Array.isArray(entry.wrong)
          ? entry.wrong
              .map((w) => (typeof w?.concept === "string" ? w.concept.trim() : ""))
              .filter(Boolean)
          : [];

        allAttempts.push({
          topic,
          documentId,
          timeIso,
          score,
          total,
          wrongConcepts,
        });

        const ts = new Date(timeIso).getTime();
        if (Number.isNaN(ts) || ts < startMs || ts >= endMs) continue;

        const dateKey = toIstDateKey(timeIso);
        const percent = total > 0 ? Math.round((score / total) * 100) : 0;
        const learned = percent >= 80;
        const quizDedupe = `${quizId}|${timeIso}`;
        quizSeen.add(quizDedupe);

        const day = ensureDay(dateKey);
        day.quizzes.push({
          quizId,
          documentId,
          topic,
          score,
          total,
          percent,
          timeIso,
          timeIstLabel: formatIstTime(timeIso),
          learned,
        });

        if (learned) {
          const exists = day.learnedTopics.some(
            (t) => t.topic.toLowerCase() === topic.toLowerCase()
          );
          if (!exists) {
            day.learnedTopics.push({ topic, documentId, quizId, percent });
          }
        } else {
          addStudied({
            dateKey,
            topic,
            source: "quiz",
            documentId,
            sourceId: quizId,
            timeIso,
          });
        }
      }
    }

    // 2. Real studied topics from AI Tutor conversations (within visible month)
    for (const conv of convRows ?? []) {
      const timeIso = conv.created_at as string | null;
      const title = ((conv.title as string | null) ?? "").trim();
      if (!timeIso || !title) continue;
      addStudied({
        dateKey: toIstDateKey(timeIso),
        topic: title,
        source: "tutor",
        documentId: (conv.document_id as string | null) ?? null,
        sourceId: (conv.id as string | null) ?? null,
        timeIso,
      });
    }

    // 3. Real studied topics from Concept Bridge explanations (within visible month)
    for (const exp of expRows ?? []) {
      const timeIso = exp.created_at as string | null;
      const concept = ((exp.concept as string | null) ?? "").trim();
      if (!timeIso || !concept) continue;
      const cleanLabel = concept.replace(/^Concept Map:\s*/i, "").trim() || concept;
      addStudied({
        dateKey: toIstDateKey(timeIso),
        topic: cleanLabel,
        source: "concept",
        documentId: (exp.document_id as string | null) ?? null,
        sourceId: (exp.id as string | null) ?? null,
        timeIso,
      });
    }

    // 4. Real studied topics from Diagram Explorer (within visible month)
    for (const diag of diagRows ?? []) {
      const timeIso = diag.created_at as string | null;
      const title = ((diag.title as string | null) ?? "").trim();
      if (!timeIso || !title) continue;
      addStudied({
        dateKey: toIstDateKey(timeIso),
        topic: title,
        source: "diagram",
        documentId: (diag.document_id as string | null) ?? null,
        sourceId: (diag.id as string | null) ?? null,
        timeIso,
      });
    }

    // 5. Optional rows from `public.learning_log` (if migration 009 has been applied)
    if (!logErr && Array.isArray(logRows)) {
      for (const row of logRows) {
        const timeIso = row.occurred_at as string | null;
        const topic = ((row.topic as string | null) ?? "").trim();
        if (!timeIso || !topic) continue;
        const dateKey = toIstDateKey(timeIso);
        const eventType = row.event_type as string;
        const documentId = (row.document_id as string | null) ?? null;
        const sourceId = (row.source_id as string | null) ?? null;

        if (eventType === "quiz") {
          const dedupe = `${sourceId ?? ""}|${timeIso}`;
          if (sourceId && quizSeen.has(dedupe)) continue;
          const score = typeof row.score === "number" ? row.score : 0;
          const total =
            typeof row.total === "number" && row.total > 0 ? row.total : 5;
          const percent = Math.round((score / total) * 100);
          const learned = percent >= 80;
          const day = ensureDay(dateKey);
          day.quizzes.push({
            quizId: sourceId ?? (row.id as string),
            documentId,
            topic,
            score,
            total,
            percent,
            timeIso,
            timeIstLabel: formatIstTime(timeIso),
            learned,
          });
          if (learned) {
            const exists = day.learnedTopics.some(
              (t) => t.topic.toLowerCase() === topic.toLowerCase()
            );
            if (!exists) {
              day.learnedTopics.push({
                topic,
                documentId,
                quizId: sourceId ?? (row.id as string),
                percent,
              });
            }
          }
        } else {
          addStudied({
            dateKey,
            topic,
            source: "log",
            documentId,
            sourceId,
            timeIso,
          });
        }
      }
    }

    // 6. Real spaced-revision schedule falling inside this visible month
    const topicStatuses = summarizeTopicStatuses(allAttempts);
    const topicToDoc = new Map<string, string>();
    for (const a of allAttempts) {
      if (a.documentId && !topicToDoc.has(a.topic.toLowerCase())) {
        topicToDoc.set(a.topic.toLowerCase(), a.documentId);
      }
    }

    for (const status of topicStatuses) {
      const targetDay = status.nextRevisionDayIst;
      if (targetDay.startsWith(`${month}-`)) {
        ensureDay(targetDay).revisionsDue.push({
          topic: status.topic,
          status: status.status,
          documentId: topicToDoc.get(status.topic.toLowerCase()) ?? null,
          nextRevisionDayIst: targetDay,
          overdue: targetDay < todayIst,
        });
      }
    }

    // Sort quizzes chronologically inside each day
    for (const day of Object.values(days)) {
      day.quizzes.sort(
        (a, b) => new Date(a.timeIso).getTime() - new Date(b.timeIso).getTime()
      );
    }

    return NextResponse.json(
      {
        month,
        todayIst,
        timeZone: INDIA_TZ,
        days,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    return errorResponse(error);
  }
}
