import { Suspense } from "react";
import { TutorView } from "@/components/features/tutor/tutor-view";
import { TUTOR_MODES, type TutorMode } from "@/lib/ai/schemas";

async function TutorLoader({
  searchParams,
}: {
  searchParams: Promise<{
    documentId?: string;
    topic?: string;
    mode?: string;
  }>;
}) {
  const params = await searchParams;
  const rawMode = params.mode ?? "ask";
  const initialMode: TutorMode = TUTOR_MODES.includes(rawMode as TutorMode)
    ? (rawMode as TutorMode)
    : "ask";

  return (
    <TutorView
      initialDocumentId={params.documentId ?? ""}
      initialTopic={params.topic ?? ""}
      initialMode={initialMode}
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
