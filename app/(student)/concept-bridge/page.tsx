import { Suspense } from "react";
import { ConceptBridgeView } from "@/components/features/concept-bridge/concept-bridge-view";

async function ConceptBridgeLoader({
  searchParams,
}: {
  searchParams: Promise<{ concept?: string; documentId?: string }>;
}) {
  const params = await searchParams;
  return (
    <ConceptBridgeView
      initialConcept={params.concept ?? ""}
      initialDocumentId={params.documentId ?? ""}
    />
  );
}

export default function ConceptBridgePage({
  searchParams,
}: {
  searchParams: Promise<{ concept?: string; documentId?: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-6xl animate-pulse space-y-4">
          <div className="h-44 rounded-card border border-border-subtle bg-card" />
          <div className="h-64 rounded-card border border-border-subtle bg-card" />
        </div>
      }
    >
      <ConceptBridgeLoader searchParams={searchParams} />
    </Suspense>
  );
}
