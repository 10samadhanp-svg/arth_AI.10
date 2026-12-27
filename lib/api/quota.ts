import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";
import { ApiError } from "./errors";

export const VISION_PAGES_DAILY_LIMIT = 20;

export interface QuotaCheckResult {
  used: number;
  limit: number;
  remaining: number;
}

function getTodayUtcDate(): string {
  return new Date().toISOString().slice(0, 10);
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
