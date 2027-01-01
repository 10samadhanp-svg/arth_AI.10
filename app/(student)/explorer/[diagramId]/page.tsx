import type { Metadata } from "next";
import { Suspense } from "react";

export const metadata: Metadata = {
  title: "Spatial Diagram Explorer — ArthAI",
};
import Link from "next/link";
import { redirect } from "next/navigation";
import { z } from "zod";
import { AlertCircle } from "lucide-react";
import { Card } from "@/components/ui";
import { DiagramExplorerView } from "@/components/features/explorer/diagram-explorer-view";
import { DiagramUpgradeCard } from "@/components/features/explorer/diagram-upgrade-card";
import { sanitizedDiagramAnalysisSchema } from "@/lib/ai/diagram";
import { SUPPORTED_LANGUAGES, type SupportedLanguage } from "@/lib/ai/schemas";
import { createClient } from "@/lib/supabase/server";

function normalizeAudioLanguage(value: unknown): SupportedLanguage {
  return SUPPORTED_LANGUAGES.includes(value as SupportedLanguage)
    ? (value as SupportedLanguage)
    : "en";
}

const uuidSchema = z.string().uuid();

function ExplorerLoadingFallback() {
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-5 animate-pulse">
      <div className="h-24 rounded-card border border-border-subtle bg-card" />
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_350px]">
        <div className="h-[460px] rounded-card border border-border-subtle bg-card" />
        <div className="h-[460px] rounded-card border border-border-subtle bg-card" />
      </div>
    </div>
  );
}

function NotFoundCard({ message }: { message: string }) {
  return (
    <div className="mx-auto max-w-4xl">
      <Card className="flex flex-col items-center gap-3 py-12 text-center">
        <AlertCircle className="h-8 w-8 text-error" aria-hidden="true" />
        <h1 className="font-heading text-xl font-semibold text-ink">
          Diagram not found
        </h1>
        <p className="max-w-md text-sm text-ink-muted">{message}</p>
        <div className="flex flex-wrap gap-2.5 pt-2">
          <Link
            href="/explorer"
            className="inline-flex h-10 items-center rounded-control border border-border-subtle bg-card px-4 text-sm font-medium text-ink hover:bg-surface-muted"
          >
            All diagrams
          </Link>
          <Link
            href="/dashboard"
            className="inline-flex h-10 items-center rounded-control bg-primary px-4 text-sm font-medium text-white hover:bg-primary-hover"
          >
            Back to Dashboard
          </Link>
        </div>
      </Card>
    </div>
  );
}

async function DiagramLoader({
  params,
}: {
  params: Promise<{ diagramId: string }>;
}) {
  const { diagramId } = await params;
  const supabase = await createClient();
  if (!supabase) {
    redirect("/login/student");
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    redirect("/login/student");
  }

  if (!uuidSchema.safeParse(diagramId).success) {
    return (
      <NotFoundCard message="This diagram link is invalid or you do not have access to it." />
    );
  }

  const { data: diagram, error } = await supabase
    .from("diagrams")
    .select("id, document_id, page_number, title, analysis, model")
    .eq("id", diagramId)
    .eq("user_id", user.id)
    .maybeSingle();

  if (error || !diagram) {
    return (
      <NotFoundCard message="We could not find this diagram in your account." />
    );
  }

  const { data: page } = await supabase
    .from("document_pages")
    .select("image_path")
    .eq("document_id", diagram.document_id as string)
    .eq("page_number", diagram.page_number as number)
    .eq("user_id", user.id)
    .maybeSingle();

  let imageUrl: string | null = null;
  if (typeof page?.image_path === "string" && page.image_path) {
    const { data: signed } = await supabase.storage
      .from("documents")
      .createSignedUrl(page.image_path, 3600);
    imageUrl = signed?.signedUrl ?? null;
  }

  const parsed = sanitizedDiagramAnalysisSchema.safeParse(diagram.analysis);
  const needsUpgrade =
    !parsed.success ||
    (parsed.data.isDiagram && parsed.data.components.length === 0);

  if (needsUpgrade) {
    const rawObj =
      diagram.analysis && typeof diagram.analysis === "object"
        ? (diagram.analysis as { title?: unknown; description?: unknown })
        : null;
    return (
      <DiagramUpgradeCard
        documentId={diagram.document_id as string}
        pageNumber={diagram.page_number as number}
        title={
          (typeof rawObj?.title === "string" && rawObj.title) ||
          (diagram.title as string) ||
          `Page ${diagram.page_number as number}`
        }
        description={
          typeof rawObj?.description === "string" ? rawObj.description : ""
        }
        imageUrl={imageUrl}
        preferGenerated={!imageUrl || diagram.model === "ai-generated"}
      />
    );
  }

  let initialAudioLanguage: SupportedLanguage = "en";
  const prefPrimary = await supabase
    .from("profiles")
    .select("spoken_language, preferred_language")
    .eq("id", user.id)
    .maybeSingle();

  if (prefPrimary.error) {
    const prefFallback = await supabase
      .from("profiles")
      .select("preferred_language")
      .eq("id", user.id)
      .maybeSingle();
    initialAudioLanguage = normalizeAudioLanguage(
      prefFallback.data?.preferred_language
    );
  } else {
    initialAudioLanguage = normalizeAudioLanguage(
      prefPrimary.data?.spoken_language ?? prefPrimary.data?.preferred_language
    );
  }

  return (
    <DiagramExplorerView
      diagramId={diagram.id as string}
      documentId={diagram.document_id as string}
      pageNumber={diagram.page_number as number}
      model={(diagram.model as string | null) ?? null}
      imageUrl={imageUrl}
      analysis={parsed.data}
      initialAudioLanguage={initialAudioLanguage}
    />
  );
}

export default function DiagramExplorerPage({
  params,
}: {
  params: Promise<{ diagramId: string }>;
}) {
  return (
    <Suspense fallback={<ExplorerLoadingFallback />}>
      <DiagramLoader params={params} />
    </Suspense>
  );
}
