import type { Metadata } from "next";
import { Suspense } from "react";
import { cookies } from "next/headers";

export const metadata: Metadata = {
  title: "Spatial Diagram Explorer — ArthAI",
};
import Link from "next/link";
import { ArrowRight, Network } from "lucide-react";
import { Badge, Card } from "@/components/ui";
import { SpatialDiagramPicker } from "@/components/features/explorer/spatial-diagram-picker";
import { UI_LANG_COOKIE, normalizeUiLanguage, translate } from "@/lib/i18n";
import { createClient } from "@/lib/supabase/server";

interface SavedDiagramRow {
  id: string;
  document_id: string;
  page_number: number;
  title: string;
  model: string | null;
  created_at: string;
}

async function SavedDiagramsSection() {
  const supabase = await createClient();
  if (!supabase) return null;

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const cookieStore = await cookies();
  const lang = normalizeUiLanguage(cookieStore.get(UI_LANG_COOKIE)?.value);

  const { data } = await supabase
    .from("diagrams")
    .select("id, document_id, page_number, title, model, created_at")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false });

  const diagrams = (data ?? []) as SavedDiagramRow[];

  return (
    <section className="mx-auto flex w-full max-w-6xl flex-col gap-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-heading text-2xl font-semibold tracking-tight text-ink">
              Spatial Diagram Narration
            </h1>
            <Badge variant="primary">{diagrams.length} saved</Badge>
          </div>
          <p className="text-sm text-ink-muted">
            Click any part of a diagram to see where it is, what it connects to,
            and hear it explained.
          </p>
        </div>
        <Link
          href="/studio"
          className="inline-flex h-10 items-center rounded-control border border-border-subtle bg-card px-4 text-sm font-medium text-ink hover:bg-surface-muted"
        >
          {translate(lang, "dashboard.openStudio")}
        </Link>
      </div>

      {/* Unified document / page / media picker inside Diagram Explorer */}
      <SpatialDiagramPicker />

      {diagrams.length === 0 ? (
        <Card className="flex flex-col items-center gap-3 py-12 text-center">
          <Network className="h-8 w-8 text-primary" aria-hidden="true" />
          <h2 className="font-heading text-lg font-semibold text-ink">
            Spatial Diagram Narration
          </h2>
          <p className="max-w-md text-sm text-ink-muted">
            Click any part of a diagram to see where it is, what it connects to,
            and hear it explained.
          </p>
          <div className="mt-1 flex flex-wrap justify-center gap-2">
            <a
              href="#diagram-document-picker"
              className="inline-flex h-10 items-center rounded-control bg-primary px-4 text-sm font-medium text-white hover:bg-primary-hover"
            >
              Choose a document
            </a>
            <Link
              href="/dashboard"
              className="inline-flex h-10 items-center rounded-control border border-border-subtle bg-card px-4 text-sm font-medium text-ink hover:bg-surface-muted"
            >
              Upload a document
            </Link>
          </div>
        </Card>
      ) : (
        <div className="flex flex-col gap-3">
          <h2 className="font-heading text-base font-semibold text-ink">
            Saved Diagrams ({diagrams.length})
          </h2>
          <div className="grid gap-4 md:grid-cols-3">
            {diagrams.map((diagram) => {
              const isGenerated = diagram.model === "ai-generated";
              return (
                <Card key={diagram.id} className="flex flex-col gap-3 p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    {isGenerated ? (
                      <Badge variant="warning">
                        AI-generated from your material
                      </Badge>
                    ) : (
                      <Badge variant="primary">Page {diagram.page_number}</Badge>
                    )}
                    {diagram.model && !isGenerated && (
                      <Badge variant="neutral">{diagram.model}</Badge>
                    )}
                  </div>
                  <h3 className="font-heading text-base font-semibold text-ink">
                    {diagram.title}
                  </h3>
                  <Link
                    href={`/explorer/${diagram.id}`}
                    className="mt-auto inline-flex items-center gap-1.5 border-t border-border-subtle pt-3 text-xs font-medium text-primary hover:text-primary-hover hover:underline"
                  >
                    <span>Open Spatial Diagram Explorer</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </Card>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}

export default function ExplorerPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-6xl animate-pulse space-y-4">
          <div className="h-20 rounded-card border border-border-subtle bg-card" />
          <div className="h-28 rounded-card border border-border-subtle bg-card" />
          <div className="grid gap-4 md:grid-cols-3">
            <div className="h-36 rounded-card border border-border-subtle bg-card" />
            <div className="h-36 rounded-card border border-border-subtle bg-card" />
            <div className="h-36 rounded-card border border-border-subtle bg-card" />
          </div>
        </div>
      }
    >
      <SavedDiagramsSection />
    </Suspense>
  );
}
