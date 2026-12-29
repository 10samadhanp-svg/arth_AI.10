import { Suspense } from "react";
import Link from "next/link";
import { ArrowRight, Network } from "lucide-react";
import { Badge, Card } from "@/components/ui";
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
          <div className="flex items-center gap-2.5">
            <h1 className="font-heading text-2xl font-semibold tracking-tight text-ink">
              Diagram Explorer
            </h1>
            <Badge variant="primary">{diagrams.length} saved</Badge>
          </div>
          <p className="text-sm text-ink-muted">
            Click any analyzed diagram from your uploaded documents to explore
            components, arrows, and narration.
          </p>
        </div>
        <Link
          href="/studio"
          className="inline-flex h-10 items-center rounded-control border border-border-subtle bg-card px-4 text-sm font-medium text-ink hover:bg-surface-muted"
        >
          Open Visual Studio
        </Link>
      </div>

      {diagrams.length === 0 ? (
        <Card className="flex flex-col items-center gap-3 py-14 text-center">
          <Network className="h-8 w-8 text-ink-muted" aria-hidden="true" />
          <h2 className="font-heading text-lg font-semibold text-ink">
            No analyzed diagrams yet
          </h2>
          <p className="max-w-md text-sm text-ink-muted">
            Open an uploaded document in Visual Studio and click Explore diagram
            on any page to analyze and save it here.
          </p>
          <div className="mt-1 flex flex-wrap gap-2">
            <Link
              href="/studio"
              className="inline-flex h-10 items-center rounded-control bg-primary px-4 text-sm font-medium text-white hover:bg-primary-hover"
            >
              Go to Visual Studio
            </Link>
            <Link
              href="/dashboard"
              className="inline-flex h-10 items-center rounded-control border border-border-subtle bg-card px-4 text-sm font-medium text-ink hover:bg-surface-muted"
            >
              Upload a document
            </Link>
          </div>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-3">
          {diagrams.map((diagram) => (
            <Card key={diagram.id} className="flex flex-col gap-3 p-5">
              <div className="flex items-center justify-between gap-2">
                <Badge variant="primary">Page {diagram.page_number}</Badge>
                {diagram.model && (
                  <Badge variant="neutral">{diagram.model}</Badge>
                )}
              </div>
              <h2 className="font-heading text-base font-semibold text-ink">
                {diagram.title}
              </h2>
              <Link
                href={`/explorer/${diagram.id}`}
                className="mt-auto inline-flex items-center gap-1.5 border-t border-border-subtle pt-3 text-xs font-medium text-primary hover:text-primary-hover hover:underline"
              >
                <span>Open Diagram Explorer</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </Card>
          ))}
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
