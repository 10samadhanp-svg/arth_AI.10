"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, ArrowLeft, RefreshCw, Sparkles } from "lucide-react";
import { Badge, Button, Card } from "@/components/ui";

export interface DiagramUpgradeCardProps {
  documentId: string;
  pageNumber: number;
  title: string;
  description: string;
  imageUrl: string | null;
  preferGenerated: boolean;
}

export function DiagramUpgradeCard({
  documentId,
  pageNumber,
  title,
  description,
  imageUrl,
  preferGenerated,
}: DiagramUpgradeCardProps) {
  const router = useRouter();
  const [upgrading, setUpgrading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleUpgrade = async () => {
    setUpgrading(true);
    setErrorMsg(null);
    try {
      const endpoint = preferGenerated
        ? "/api/diagram/generate"
        : "/api/diagram/analyze";
      const payload = preferGenerated
        ? { documentId, topic: title, force: true }
        : { documentId, pageNumber, force: true };

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = (await res.json().catch(() => ({}))) as {
        diagramId?: string;
        error?: { message?: string };
      };
      if (!res.ok) {
        setErrorMsg(
          json.error?.message ?? "Could not upgrade this diagram right now."
        );
        return;
      }
      if (json.diagramId) {
        router.push(`/explorer/${json.diagramId}`);
      }
      router.refresh();
    } catch {
      setErrorMsg("Network error while upgrading diagram. Please try again.");
    } finally {
      setUpgrading(false);
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-5">
      <Card className="flex flex-col gap-4 p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex flex-col gap-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <Link
                href="/explorer"
                className="inline-flex items-center gap-1 text-xs font-medium text-ink-muted hover:text-ink"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Spatial Diagram Explorer</span>
              </Link>
              <Badge variant="warning">Upgrade available</Badge>
            </div>
            <h1 className="font-heading text-2xl font-semibold text-ink">
              {title}
            </h1>
            <p className="text-sm text-ink-muted">
              {description ||
                "This previously saved diagram does not have clickable component positions yet. Upgrade it to enable Spatial Diagram Narration."}
            </p>
          </div>
          <Button
            variant="primary"
            loading={upgrading}
            onClick={() => void handleUpgrade()}
            className="h-10 px-4"
          >
            {preferGenerated ? (
              <Sparkles className="h-4 w-4" aria-hidden="true" />
            ) : (
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
            )}
            <span>{upgrading ? "Upgrading..." : "Upgrade this diagram"}</span>
          </Button>
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-control border border-error/30 bg-error-bg px-3.5 py-2.5 text-xs font-medium text-error"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{errorMsg}</span>
          </div>
        )}
      </Card>

      {imageUrl && (
        <Card className="flex items-center justify-center bg-sidebar p-6">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={imageUrl}
            alt={title}
            className="max-h-[560px] w-auto rounded-control border border-navy-border bg-white object-contain"
          />
        </Card>
      )}
    </div>
  );
}
