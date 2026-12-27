import { Suspense } from "react";
import { DocumentStudioView } from "@/components/features/studio/document-studio-view";

async function StudioDocumentLoader({
  params,
}: {
  params: Promise<{ documentId: string }>;
}) {
  const { documentId } = await params;
  return <DocumentStudioView documentId={documentId} />;
}

export default function DocumentStudioPage({
  params,
}: {
  params: Promise<{ documentId: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-6xl animate-pulse space-y-4">
          <div className="h-32 rounded-card border border-border-subtle bg-card" />
          <div className="h-96 rounded-card border border-border-subtle bg-card" />
        </div>
      }
    >
      <StudioDocumentLoader params={params} />
    </Suspense>
  );
}
