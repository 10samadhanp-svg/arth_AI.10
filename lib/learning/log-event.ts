import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Best-effort writer for `public.learning_log`.
 * Silently no-ops if migration `009_learning_log.sql` has not been applied yet
 * so quiz submission and studying never break.
 */
export async function recordLearningLogEvent(params: {
  userId: string;
  documentId?: string | null;
  eventType: "quiz" | "studied";
  topic: string;
  source: "quiz" | "tutor" | "concept" | "diagram";
  sourceId?: string | null;
  score?: number | null;
  total?: number | null;
  occurredAtIso?: string;
}): Promise<void> {
  try {
    const admin = createAdminClient();
    const { error } = await admin.from("learning_log").insert({
      user_id: params.userId,
      document_id: params.documentId ?? null,
      event_type: params.eventType,
      topic: params.topic.trim().slice(0, 160) || "General",
      source: params.source,
      source_id: params.sourceId ?? null,
      score: typeof params.score === "number" ? params.score : null,
      total: typeof params.total === "number" ? params.total : null,
      occurred_at: params.occurredAtIso ?? new Date().toISOString(),
    });
    if (error) {
      const code = (error as { code?: string }).code ?? "";
      // 42P01 = relation does not exist (migration not run yet)
      if (code !== "42P01") {
        console.warn("Learning log insert skipped:", error.message);
      }
    }
  } catch {
    // Non-critical best-effort logging
  }
}
