import { NextResponse } from "next/server";
import { requireUser } from "@/lib/api/auth";
import { ApiError, errorResponse } from "@/lib/api/errors";
import {
  summarizeTopicStatuses,
  toIstDateKey,
  type TopicAttemptSnapshot,
} from "@/lib/learning/topics";
import { createAdminClient } from "@/lib/supabase/admin";

interface StoredAttemptEntry {
  time?: unknown;
  score?: unknown;
  total?: unknown;
  wrong?: Array<{ concept?: unknown }>;
}

export async function GET() {
  try {
    const { supabase, user } = await requireUser();
    const todayIst = toIstDateKey(new Date());

    const admin = createAdminClient();
    const [{ data: quizRows, error: qErr }, { data: convRows }] =
      await Promise.all([
        admin
          .from("quizzes")
          .select("id, document_id, topic, language, questions, results, created_at")
          .eq("user_id", user.id)
          .order("created_at", { ascending: false })
          .limit(100),
        supabase
          .from("conversations")
          .select("title, created_at")
          .eq("user_id", user.id)
          .order("created_at", { ascending: false })
          .limit(40),
      ]);

    if (qErr) {
      console.error("Failed to load tracker quizzes:", qErr);
      throw new ApiError("SERVER", "Could not load your study tracker.", true);
    }

    const attempts: Array<TopicAttemptSnapshot & { documentId: string | null }> = [];
    const todayByTopic = new Map<string, number>();

    for (const row of quizRows ?? []) {
      const topic = ((row.topic as string | null) ?? "General").trim() || "General";
      const docId = (row.document_id as string | null) ?? null;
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

        attempts.push({
          topic,
          documentId: docId,
          timeIso,
          score,
          total,
          wrongConcepts,
        });

        if (toIstDateKey(timeIso) === todayIst) {
          todayByTopic.set(topic, (todayByTopic.get(topic) ?? 0) + 1);
        }
      }
    }

    const topicStatuses = summarizeTopicStatuses(attempts);
    const topicToDoc = new Map<string, string>();
    for (const a of attempts) {
      if (a.documentId && !topicToDoc.has(a.topic.toLowerCase())) {
        topicToDoc.set(a.topic.toLowerCase(), a.documentId);
      }
    }

    const dueRevisions = topicStatuses
      .filter((t) => t.revisionDue)
      .map((t) => ({
        ...t,
        documentId: topicToDoc.get(t.topic.toLowerCase()) ?? null,
      }));

    // Topics chatted about today (explicitly NOT marked "learned" without passing a quiz!)
    const discussedSet = new Set<string>();
    for (const conv of convRows ?? []) {
      const createdAt = conv.created_at as string | null;
      if (createdAt && toIstDateKey(createdAt) === todayIst) {
        const title = ((conv.title as string | null) ?? "").trim();
        if (title) discussedSet.add(title);
      }
    }

    return NextResponse.json(
      {
        todayIst,
        timeZone: "Asia/Kolkata",
        quizzesTodayByTopic: Array.from(todayByTopic.entries()).map(
          ([topic, count]) => ({ topic, count })
        ),
        topicsDiscussedToday: Array.from(discussedSet).slice(0, 8),
        topicStatuses: topicStatuses.slice(0, 20),
        dueRevisions: dueRevisions.slice(0, 6),
        counts: {
          learned: topicStatuses.filter((t) => t.status === "learned").length,
          weak: topicStatuses.filter((t) => t.status === "weak").length,
          due: dueRevisions.length,
        },
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    return errorResponse(error);
  }
}
