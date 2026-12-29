import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApprovedTeacher } from "@/lib/api/auth";
import { ApiError, errorResponse } from "@/lib/api/errors";
import {
  CLUSTER_DAILY_LIMIT,
  bumpDailyUsage,
  checkDailyQuotaAvailable,
} from "@/lib/api/quota";
import { parseJson } from "@/lib/api/validate";
import { clusterDoubtsWithGemini } from "@/lib/ai/gemini";
import { redactPii } from "@/lib/doubts/privacy";
import { createAdminClient } from "@/lib/supabase/admin";

const clusterRequestSchema = z.object({
  days: z.number().int().min(1).max(90).optional().default(14),
});

export async function POST(request: Request) {
  try {
    const { user } = await requireApprovedTeacher();
    const body = await parseJson(request, clusterRequestSchema);

    await checkDailyQuotaAvailable({
      userId: user.id,
      kind: "doubt_cluster",
      limit: CLUSTER_DAILY_LIMIT,
    });

    const sinceIso = new Date(
      Date.now() - body.days * 24 * 60 * 60 * 1000
    ).toISOString();

    const admin = createAdminClient();
    const { data: rows, error: readErr } = await admin
      .from("student_doubts")
      .select("id, topic, question")
      .eq("is_demo", false)
      .gte("created_at", sinceIso);

    if (readErr) {
      console.error("Failed to load doubts for clustering:", readErr);
      throw new ApiError("SERVER", "Could not load doubts for clustering.", true);
    }

    const realRows = rows ?? [];
    if (realRows.length === 0) {
      return NextResponse.json({
        clustersUpdated: 0,
        usedFallback: false,
      });
    }

    // Redact names, emails, and phone numbers BEFORE sending to Gemini or keyword rules
    const prepared = realRows.map((r) => ({
      id: r.id as string,
      topic: ((r.topic as string | null) ?? "General").slice(0, 80),
      redactedQuestion: redactPii((r.question as string | null) ?? ""),
    }));

    const { clusters, usedFallback } = await clusterDoubtsWithGemini(prepared);

    await bumpDailyUsage({
      userId: user.id,
      kind: "doubt_cluster",
      limit: CLUSTER_DAILY_LIMIT,
    });

    // Replace real clusters only
    await admin
      .from("student_doubts")
      .update({ cluster_id: null })
      .eq("is_demo", false);

    await admin.from("doubt_clusters").delete().eq("is_demo", false);

    let updatedCount = 0;
    for (const cluster of clusters) {
      const { data: created, error: insertErr } = await admin
        .from("doubt_clusters")
        .insert({
          topic: cluster.topic.slice(0, 80),
          label: cluster.label.slice(0, 160),
          suggestion: cluster.suggestion.slice(0, 320),
          is_demo: false,
        })
        .select("id")
        .single();

      if (insertErr || !created) {
        console.error("Failed to insert doubt cluster:", insertErr);
        continue;
      }

      const { error: linkErr } = await admin
        .from("student_doubts")
        .update({ cluster_id: created.id as string })
        .in("id", cluster.doubtIds)
        .eq("is_demo", false);

      if (linkErr) {
        console.error("Failed to link doubts to cluster:", linkErr);
      }
      updatedCount += 1;
    }

    return NextResponse.json({
      clustersUpdated: updatedCount,
      usedFallback,
    });
  } catch (error) {
    return errorResponse(error);
  }
}
