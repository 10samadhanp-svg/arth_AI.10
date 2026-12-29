import { NextResponse } from "next/server";
import { requireApprovedTeacher } from "@/lib/api/auth";
import { ApiError, errorResponse } from "@/lib/api/errors";
import {
  filterClustersForMinStudents,
  type ClusterWithContributors,
} from "@/lib/doubts/privacy";
import { createAdminClient } from "@/lib/supabase/admin";

const MIN_DISTINCT_STUDENTS_REAL = 3;

export async function GET() {
  try {
    await requireApprovedTeacher();

    const admin = createAdminClient();
    const [{ data: doubts, error: dErr }, { data: clusters, error: cErr }] =
      await Promise.all([
        admin
          .from("student_doubts")
          .select("id, user_id, topic, cluster_id")
          .eq("is_demo", false),
        admin
          .from("doubt_clusters")
          .select("id, topic, label, suggestion")
          .eq("is_demo", false),
      ]);

    if (dErr || cErr) {
      console.error("Failed to load insights data:", dErr ?? cErr);
      throw new ApiError("SERVER", "Could not load teacher insights.", true);
    }

    const clusterMap = new Map<
      string,
      Omit<ClusterWithContributors, "distinctStudentIds"> & {
        distinctStudentIds: Set<string>;
      }
    >();
    for (const c of clusters ?? []) {
      clusterMap.set(c.id as string, {
        id: c.id as string,
        topic: ((c.topic as string | null) ?? "General").trim() || "General",
        label: (c.label as string) || "Topic cluster",
        suggestion: (c.suggestion as string) || "",
        count: 0,
        distinctStudentIds: new Set<string>(),
      });
    }

    for (const d of doubts ?? []) {
      const clusterId = d.cluster_id as string | null;
      if (!clusterId) continue;
      const target = clusterMap.get(clusterId);
      if (!target) continue;
      target.count += 1;
      target.distinctStudentIds.add(d.user_id as string);
    }

    // Show ONLY real clusters with >= 3 DIFFERENT students
    const visibleClusters = filterClustersForMinStudents(
      Array.from(clusterMap.values()),
      MIN_DISTINCT_STUDENTS_REAL
    );

    const topicCounts = new Map<string, number>();
    for (const c of visibleClusters) {
      topicCounts.set(c.topic, (topicCounts.get(c.topic) ?? 0) + c.count);
    }
    const topics = Array.from(topicCounts.entries())
      .map(([topic, count]) => ({ topic, count }))
      .sort((a, b) => b.count - a.count);

    const totalVisibleDoubts = visibleClusters.reduce((sum, c) => sum + c.count, 0);
    const suggestions = Array.from(
      new Set(visibleClusters.map((c) => c.suggestion).filter(Boolean))
    ).slice(0, 6);

    // NEVER return student names, emails, user IDs, or exact student questions.
    return NextResponse.json(
      {
        totals: {
          doubts: totalVisibleDoubts,
          clusters: visibleClusters.length,
          topics: topics.length,
        },
        topics,
        clusters: visibleClusters,
        suggestions,
        minStudentsRequired: MIN_DISTINCT_STUDENTS_REAL,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    return errorResponse(error);
  }
}
