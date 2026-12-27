import { Suspense } from "react";
import Link from "next/link";
import { ArrowRight, Network } from "lucide-react";
import { Badge, Card } from "@/components/ui";
import { ExplorerView } from "@/components/features/explorer/explorer-view";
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
    <section className="mx-auto flex w-full max-w-6xl flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <h2 className="font-heading text-lg font-semibold text-ink">
            Your Saved Diagrams
          </h2>
          <Badge variant="success">{diagrams.length} saved</Badge>
        </div>
        <Link
          href="/library"
          className="text-xs font-medium text-primary hover:text-primary-hover hover:underline"
        >
          Open My Library
        </Link>
      </div>

      {diagrams.length === 0 ? (
        <Card className="flex flex-col items-center gap-2 py-8 text-center">
          <Network className="h-6 w-6 text-ink-muted" aria-hidden="true" />
          <p className="text-sm font-medium text-ink">No saved diagrams yet</p>
          <p className="max-w-md text-xs text-ink-muted">
            Open an uploaded document in Visual Studio and click Explore diagram
            to analyze a page and save it here.
          </p>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-3">
          {diagrams.map((diagram) => (
            <Card key={diagram.id} className="flex flex-col gap-3 p-4">
              <div className="flex items-center justify-between gap-2">
                <Badge variant="primary">Page {diagram.page_number}</Badge>
                {diagram.model && (
                  <Badge variant="neutral">{diagram.model}</Badge>
                )}
              </div>
              <h3 className="font-heading text-sm font-semibold text-ink">
                {diagram.title}
              </h3>
              <Link
                href={`/explorer/${diagram.id}`}
                className="mt-auto inline-flex items-center gap-1 text-xs font-medium text-primary hover:text-primary-hover hover:underline"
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
    <div className="flex flex-col gap-8">
      <Suspense
        fallback={
          <div className="mx-auto h-32 w-full max-w-6xl animate-pulse rounded-card border border-border-subtle bg-card" />
        }
      >
        <SavedDiagramsSection />
      </Suspense>

      <div className="border-t border-border-subtle pt-6">
        <ExplorerView />
      </div>
    </div>
  );
}
