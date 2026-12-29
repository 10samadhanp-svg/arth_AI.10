import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";
import { ApiError } from "./errors";

export const VISION_PAGES_DAILY_LIMIT = 20;
export const DIAGRAM_DAILY_LIMIT = 10;
export const EXPLAIN_DAILY_LIMIT = 40;
export const TUTOR_DAILY_LIMIT = 40;
export const TRANSCRIBE_DAILY_LIMIT = 40;
export const AUDIO_DAILY_LIMIT = 10;
export const QUIZ_DAILY_LIMIT = 10;
export const CLUSTER_DAILY_LIMIT = 10;
export const VIDEO_DAILY_LIMIT = 5;

export interface QuotaCheckResult {
  used: number;
  limit: number;
  remaining: number;
}

function getTodayUtcDate(): string {
  return new Date().toISOString().slice(0, 10);
}

/**
 * Checks whether the user still has room under their daily limit WITHOUT
 * incrementing `ai_usage`. Use before expensive AI calls so failed calls
 * are never counted against the user's quota.
 */
export async function checkDailyQuotaAvailable(params: {
  userId: string;
  kind: string;
  limit: number;
}): Promise<void> {
  const { userId, kind, limit } = params;
  const day = getTodayUtcDate();
  const admin = createAdminClient();

  const { data: existing, error: readError } = await admin
    .from("ai_usage")
    .select("count")
    .eq("user_id", userId)
    .eq("day", day)
    .eq("kind", kind)
    .maybeSingle();

  if (readError) {
    throw new ApiError(
      "SERVER",
      "Could not check today's AI usage limit. Make sure ai_usage table grants are configured.",
      false
    );
  }

  const currentCount = typeof existing?.count === "number" ? existing.count : 0;
  if (currentCount >= limit) {
    throw new ApiError(
      "AI_QUOTA",
      "Today's AI limit is reached. Saved content still works.",
      false
    );
  }
}

/**
 * Checks whether the user can consume `amount` units of `kind` today,
 * and increments the counter in `ai_usage` using the server-only secret key.
 */
export async function consumeDailyQuota(params: {
  userId: string;
  kind: string;
  amount: number;
  limit: number;
}): Promise<QuotaCheckResult> {
  const { userId, kind, amount, limit } = params;
  const day = getTodayUtcDate();
  const admin = createAdminClient();

  const { data: existing, error: readError } = await admin
    .from("ai_usage")
    .select("count")
    .eq("user_id", userId)
    .eq("day", day)
    .eq("kind", kind)
    .maybeSingle();

  if (readError) {
    throw new ApiError(
      "SERVER",
      "Could not check today's AI usage limit. Make sure ai_usage table grants are configured.",
      false
    );
  }

  const currentCount = typeof existing?.count === "number" ? existing.count : 0;
  if (currentCount + amount > limit) {
    throw new ApiError(
      "AI_QUOTA",
      "Today's AI limit is reached. Saved content still works.",
      false
    );
  }

  const nextCount = currentCount + amount;
  const { error: upsertError } = await admin.from("ai_usage").upsert(
    {
      user_id: userId,
      day,
      kind,
      count: nextCount,
    },
    { onConflict: "user_id,day,kind" }
  );

  if (upsertError) {
    throw new ApiError(
      "SERVER",
      "Could not update today's AI usage limit.",
      false
    );
  }

  return {
    used: nextCount,
    limit,
    remaining: Math.max(0, limit - nextCount),
  };
}

/**
 * Increments daily AI usage via the database `bump_ai_usage` RPC when available,
 * falling back to `consumeDailyQuota` on `ai_usage` if the RPC signature differs.
 */
export async function bumpDailyUsage(params: {
  userId: string;
  kind: string;
  limit: number;
}): Promise<void> {
  const { userId, kind, limit } = params;
  const admin = createAdminClient();

  const { data, error } = await admin.rpc("bump_ai_usage", {
    p_user_id: userId,
    p_kind: kind,
    p_limit: limit,
  });

  if (!error) {
    if (data === false) {
      throw new ApiError(
        "AI_QUOTA",
        "Today's AI limit is reached. Saved content still works.",
        false
      );
    }
    if (typeof data === "number" && data > limit) {
      throw new ApiError(
        "AI_QUOTA",
        "Today's AI limit is reached. Saved content still works.",
        false
      );
    }
    return;
  }

  // Fallback when RPC is absent or has a different parameter signature.
  const maybeCode = (error as { code?: string }).code;
  if (maybeCode === "PGRST202" || maybeCode === "42883") {
    await consumeDailyQuota({ userId, kind, amount: 1, limit });
    return;
  }

  throw new ApiError(
    "SERVER",
    "Could not check today's AI usage limit.",
    false
  );
}
