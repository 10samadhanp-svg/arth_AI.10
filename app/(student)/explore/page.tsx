import type { Metadata } from "next";
import { Suspense } from "react";
import { ExploreView } from "@/components/features/explore/explore-view";

export const metadata: Metadata = {
  title: "STEM Labs — ArthAI",
};

export default function ExplorePage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-6xl animate-pulse space-y-4">
          <div className="h-24 rounded-card border border-border-subtle bg-card" />
          <div className="h-96 rounded-card border border-border-subtle bg-card" />
        </div>
      }
    >
      <ExploreView />
    </Suspense>
  );
}
