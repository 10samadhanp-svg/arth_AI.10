import { Suspense } from "react";
import { z } from "zod";
import { TutorView } from "@/components/features/tutor/tutor-view";
import { getLatestWrongAnswers } from "@/lib/ai/quiz";
import {
  SUPPORTED_LANGUAGES,
  TUTOR_MODES,
  type SupportedLanguage,
  type TutorMode,
} from "@/lib/ai/schemas";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

const uuidSchema = z.string().uuid();

async function TutorLoader({
  searchParams,
}: {
  searchParams: Promise<{
    documentId?: string;
    topic?: string;
    mode?: string;
    quizId?: string;
    diagramId?: string;
    componentId?: string;
    q?: string;
  }>;
}) {
  const params = await searchParams;
  const rawMode = params.mode ?? "ask";
  const initialMode: TutorMode = TUTOR_MODES.includes(rawMode as TutorMode)
    ? (rawMode as TutorMode)
    : "ask";

  let initialDocumentId = params.documentId ?? "";
  let initialTopic = params.topic ?? "";
  let initialLanguage: SupportedLanguage | undefined;
  let initialQuizId = "";
  let initialWeakTopics: string[] = [];
  let initialDiagramId = "";
  let initialDiagramTitle = "";
  let initialSelectedComponentId = "";
  let initialSelectedComponentName = "";

  if (params.diagramId && uuidSchema.safeParse(params.diagramId).success) {
    const supabase = await createClient();
    const userRes = supabase ? await supabase.auth.getUser() : null;
    const user = userRes?.data?.user;
    if (user && supabase) {
      const { data: diag } = await supabase
        .from("diagrams")
        .select("id, document_id, title, analysis")
        .eq("id", params.diagramId)
        .eq("user_id", user.id)
        .maybeSingle();

      if (diag) {
        initialDiagramId = diag.id as string;
        initialDiagramTitle = (diag.title as string) || "Diagram";
        initialDocumentId = (diag.document_id as string) || initialDocumentId;
        const comps = (
          diag.analysis as { components?: Array<{ id: string; name: string }> } | null
        )?.components;
        const match =
          params.componentId && Array.isArray(comps)
            ? comps.find((c) => c.id === params.componentId)
            : undefined;
        if (match) {
          initialSelectedComponentId = match.id;
          initialSelectedComponentName = match.name;
          if (!initialTopic) initialTopic = match.name;
        }
      }
    }
  }

  if (params.quizId && uuidSchema.safeParse(params.quizId).success) {
    const supabase = await createClient();
    const userRes = supabase ? await supabase.auth.getUser() : null;
    const user = userRes?.data?.user;

    if (user) {
      const admin = createAdminClient();
      const { data: quiz } = await admin
        .from("quizzes")
        .select("id, document_id, topic, language, results")
        .eq("id", params.quizId)
        .eq("user_id", user.id)
        .maybeSingle();

      if (quiz) {
        initialQuizId = quiz.id as string;
        initialDocumentId = (quiz.document_id as string) || initialDocumentId;
        if (SUPPORTED_LANGUAGES.includes(quiz.language as SupportedLanguage)) {
          initialLanguage = quiz.language as SupportedLanguage;
        }
        const wrong = getLatestWrongAnswers(quiz.results);
        initialWeakTopics = Array.from(
          new Set(wrong.map((w) => w.concept).filter(Boolean))
        );
        if (!initialTopic) {
          initialTopic =
            initialWeakTopics.length > 0
              ? initialWeakTopics.join(", ").slice(0, 160)
              : (quiz.topic as string) || "";
        }
      }
    }
  }

  return (
    <TutorView
      initialDocumentId={initialDocumentId}
      initialTopic={initialTopic}
      initialMode={initialMode}
      initialLanguage={initialLanguage}
      initialQuizId={initialQuizId}
      initialWeakTopics={initialWeakTopics}
      initialDiagramId={initialDiagramId}
      initialDiagramTitle={initialDiagramTitle}
      initialSelectedComponentId={initialSelectedComponentId}
      initialSelectedComponentName={initialSelectedComponentName}
      initialQuestion={typeof params.q === "string" ? params.q.slice(0, 1000) : ""}
    />
  );
}

export default function TutorPage({
  searchParams,
}: {
  searchParams: Promise<{
    documentId?: string;
    topic?: string;
    mode?: string;
    quizId?: string;
    diagramId?: string;
    componentId?: string;
    q?: string;
  }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-5xl animate-pulse space-y-4">
          <div className="h-36 rounded-card border border-border-subtle bg-card" />
          <div className="h-52 rounded-card border border-border-subtle bg-card" />
        </div>
      }
    >
      <TutorLoader searchParams={searchParams} />
    </Suspense>
  );
}
