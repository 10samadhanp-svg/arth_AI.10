"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, BookOpen, Network } from "lucide-react";
import { PageHeader } from "@/components/layout";
import { useI18n } from "@/components/i18n/i18n-provider";
import { Badge, Card } from "@/components/ui";
import { StudyTrackerCard } from "./study-tracker-card";
import { UnifiedUploadBox } from "@/components/features/upload/unified-upload-box";

interface ContinueLearningItem {
  id: string;
  title: string;
  subject: string;
  meta: string;
  badge: string;
  href: string;
  actionLabel: string;
  createdAt: string;
}

export interface DashboardViewProps {
  firstName?: string;
}

export function DashboardView({ firstName = "Student" }: DashboardViewProps) {
  const { t } = useI18n();
  const [continueItems, setContinueItems] = useState<ContinueLearningItem[]>([]);
  const [continueLoaded, setContinueLoaded] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([fetch("/api/documents"), fetch("/api/bundles")])
      .then(async ([docsRes, bundlesRes]) => {
        const docsJson = docsRes.ok
          ? ((await docsRes.json()) as {
              documents?: Array<{
                id: string;
                title: string;
                subject: string;
                status: string;
                pageCount: number;
                createdAt: string;
              }>;
            })
          : { documents: [] };
        const bundlesJson = bundlesRes.ok
          ? ((await bundlesRes.json()) as {
              bundles?: Array<{
                id: string;
                title: string;
                subject: string;
                itemType: string;
                openHref: string;
                createdAt: string;
              }>;
            })
          : { bundles: [] };

        if (!active) return;

        const merged: ContinueLearningItem[] = [
          ...(docsJson.documents ?? []).map((doc) => ({
            id: `doc-${doc.id}`,
            title: doc.title,
            subject: doc.subject,
            meta: `${doc.pageCount} ${doc.pageCount === 1 ? "page" : "pages"} · ${doc.status}`,
            badge: "Document",
            href: `/studio/${doc.id}`,
            actionLabel: "Resume",
            createdAt: doc.createdAt,
          })),
          ...(bundlesJson.bundles ?? []).map((b) => ({
            id: `bundle-${b.id}`,
            title: b.title,
            subject: b.subject,
            meta: `Saved ${b.itemType}`,
            badge: "Saved",
            href: b.openHref,
            actionLabel: "Open",
            createdAt: b.createdAt,
          })),
        ];

        merged.sort((a, b) => {
          const tA = new Date(a.createdAt).getTime() || 0;
          const tB = new Date(b.createdAt).getTime() || 0;
          return tB - tA;
        });

        setContinueItems(merged.slice(0, 3));
      })
      .catch(() => {
        // Leave Continue Learning empty if offline or unavailable.
      })
      .finally(() => {
        if (active) setContinueLoaded(true);
      });

    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <PageHeader
        title={`${t("dashboard.welcome")}, ${firstName}`}
        badge={t("dashboard.badge")}
        subtitle={t("dashboard.subtitle")}
      />

      {/* Flagship dark hero card */}
      <section className="rounded-card border border-navy-border bg-sidebar p-6 text-on-sidebar lg:p-8">
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)] lg:items-center">
          <div className="flex flex-col gap-4">
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-sidebar-muted">
              {t("dashboard.heroEyebrow")}
            </p>
            <h2 className="font-heading text-3xl font-semibold leading-tight tracking-tight text-white sm:text-[34px]">
              {t("dashboard.heroTitleLine1")}
              <br />
              {t("dashboard.heroTitleLine2")}
            </h2>
            <p className="max-w-md text-sm leading-relaxed text-sidebar-muted">
              {t("dashboard.heroSubtitle")}
            </p>

            {/* Shared 4-tab upload box (File, Video, Link, Text) */}
            <div className="mt-1">
              <UnifiedUploadBox />
            </div>

            <p className="text-[11px] text-sidebar-muted">
              {t("dashboard.privacyNotice")}
            </p>
          </div>

          {/* Right: concise real workflow overview */}
          <div className="flex flex-col gap-3 rounded-card border border-navy-border bg-navy-surface/70 p-5">
            <p className="font-heading text-sm font-semibold text-on-sidebar">
              {t("dashboard.howItWorks")}
            </p>
            {[
              {
                step: "1",
                title: t("dashboard.step1Title"),
                text: t("dashboard.step1Text"),
              },
              {
                step: "2",
                title: t("dashboard.step2Title"),
                text: t("dashboard.step2Text"),
              },
              {
                step: "3",
                title: t("dashboard.step3Title"),
                text: t("dashboard.step3Text"),
              },
            ].map((item) => (
              <div
                key={item.step}
                className="flex items-start gap-3 rounded-control border border-navy-border bg-sidebar/60 p-3.5"
              >
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary font-mono text-xs font-semibold text-white">
                  {item.step}
                </span>
                <div>
                  <p className="text-xs font-semibold text-on-sidebar">
                    {item.title}
                  </p>
                  <p className="mt-0.5 text-xs leading-relaxed text-sidebar-muted">
                    {item.text}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Explore Learning Workspaces */}
      <section className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-heading text-lg font-semibold text-ink">
            {t("dashboard.exploreWorkspaces")}
          </h2>
          <p className="text-xs text-ink-muted">
            {t("dashboard.exploreSubtitle")}
          </p>
        </div>

        <div className="grid gap-5 md:grid-cols-2">
          <Card className="flex flex-col gap-4 p-6">
            <span
              className="flex h-10 w-10 items-center justify-center rounded-control bg-highlight text-primary"
              aria-hidden="true"
            >
              <BookOpen className="h-5 w-5" />
            </span>
            <div className="flex flex-col gap-1">
              <h3 className="font-heading text-base font-semibold text-ink">
                {t("nav.studio")}
              </h3>
              <p className="text-sm leading-relaxed text-ink-muted">
                {t("dashboard.studioCardDesc")}
              </p>
            </div>
            <Link
              href="/studio"
              className="mt-auto inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:text-primary-hover hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <span>{t("dashboard.openStudio")}</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </Card>

          <Card className="flex flex-col gap-4 p-6">
            <span
              className="flex h-10 w-10 items-center justify-center rounded-control bg-highlight text-primary"
              aria-hidden="true"
            >
              <Network className="h-5 w-5" />
            </span>
            <div className="flex flex-col gap-1">
              <h3 className="font-heading text-base font-semibold text-ink">
                {t("nav.explorer")}
              </h3>
              <p className="text-sm leading-relaxed text-ink-muted">
                {t("dashboard.explorerCardDesc")}
              </p>
            </div>
            <Link
              href="/explorer"
              className="mt-auto inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:text-primary-hover hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <span>{t("dashboard.openExplorer")}</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </Card>
        </div>
      </section>

      {/* Continue Learning (real data) */}
      <section className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <h2 className="font-heading text-lg font-semibold text-ink">
              {t("dashboard.continueLearning")}
            </h2>
          </div>
          <Link
            href="/library"
            className="text-xs font-medium text-primary hover:text-primary-hover hover:underline"
          >
            {t("dashboard.viewLibrary")}
          </Link>
        </div>

        {!continueLoaded ? (
          <div className="grid gap-5 md:grid-cols-3">
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className="h-36 animate-pulse rounded-card border border-border-subtle bg-card"
              />
            ))}
          </div>
        ) : continueItems.length === 0 ? (
          <Card className="flex flex-col items-center gap-2.5 py-10 text-center">
            <BookOpen className="h-6 w-6 text-ink-muted" aria-hidden="true" />
            <p className="font-heading text-base font-semibold text-ink">
              {t("dashboard.nothingSavedTitle")}
            </p>
            <p className="max-w-md text-xs text-ink-muted">
              {t("dashboard.nothingSavedText")}
            </p>
          </Card>
        ) : (
          <div className="grid gap-5 md:grid-cols-3">
            {continueItems.map((item) => (
              <Card key={item.id} className="flex flex-col gap-4 p-5">
                <div className="flex items-center justify-between gap-2">
                  <Badge variant="primary">{item.subject}</Badge>
                  <Badge variant="neutral">{item.badge}</Badge>
                </div>

                <div className="flex flex-col gap-1">
                  <h3 className="font-heading text-base font-semibold text-ink">
                    {item.title}
                  </h3>
                  <p className="text-xs text-ink-muted">{item.meta}</p>
                </div>

                <div className="mt-auto flex items-center justify-between border-t border-border-subtle pt-3 text-xs">
                  <span className="text-ink-muted">
                    {new Date(item.createdAt).toLocaleDateString()}
                  </span>
                  <Link
                    href={item.href}
                    className="font-medium text-primary hover:text-primary-hover hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                  >
                    {item.actionLabel === "Resume"
                      ? t("dashboard.resume")
                      : t("common.open")}
                  </Link>
                </div>
              </Card>
            ))}
          </div>
        )}
      </section>

      <StudyTrackerCard />
    </div>
  );
}
