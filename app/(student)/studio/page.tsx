import { Suspense } from "react";
import { cookies } from "next/headers";
import Link from "next/link";
import { ArrowRight, BookOpen, FileText } from "lucide-react";
import { Badge, Card } from "@/components/ui";
import { UI_LANG_COOKIE, normalizeUiLanguage, translate } from "@/lib/i18n";
import { createClient } from "@/lib/supabase/server";

interface DocumentRow {
  id: string;
  title: string;
  subject: string;
  status: string;
  page_count: number;
  created_at: string;
}

async function StudioDocumentsList() {
  const supabase = await createClient();
  if (!supabase) return null;

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const cookieStore = await cookies();
  const lang = normalizeUiLanguage(cookieStore.get(UI_LANG_COOKIE)?.value);

  const { data } = await supabase
    .from("documents")
    .select("id, title, subject, status, page_count, created_at")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false });

  const docs = (data ?? []) as DocumentRow[];

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2.5">
            <h1 className="font-heading text-2xl font-semibold tracking-tight text-ink">
              {translate(lang, "studio.title")}
            </h1>
            <Badge variant="primary">{docs.length} uploaded</Badge>
          </div>
          <p className="text-sm text-ink-muted">
            {translate(lang, "studio.subtitle")}
          </p>
        </div>

        <Link
          href="/dashboard"
          className="inline-flex h-10 items-center rounded-control bg-primary px-4 text-sm font-medium text-white hover:bg-primary-hover"
        >
          {translate(lang, "common.uploadNewFile")}
        </Link>
      </div>

      {docs.length === 0 ? (
        <Card className="flex flex-col items-center gap-3 py-14 text-center">
          <FileText className="h-8 w-8 text-ink-muted" aria-hidden="true" />
          <h2 className="font-heading text-lg font-semibold text-ink">
            {translate(lang, "studio.emptyTitle")}
          </h2>
          <p className="max-w-md text-sm text-ink-muted">
            {translate(lang, "studio.emptyText")}
          </p>
          <Link
            href="/dashboard"
            className="mt-1 inline-flex h-10 items-center rounded-control bg-primary px-4 text-sm font-medium text-white hover:bg-primary-hover"
          >
            {translate(lang, "common.goToDashboard")}
          </Link>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-3">
          {docs.map((doc) => {
            const statusVariant =
              doc.status === "ready"
                ? "success"
                : doc.status === "failed"
                  ? "error"
                  : "warning";
            return (
              <Card key={doc.id} className="flex flex-col gap-3 p-5">
                <div className="flex items-center justify-between gap-2">
                  <Badge variant={statusVariant}>{doc.status}</Badge>
                  <BookOpen
                    className="h-4 w-4 text-ink-muted"
                    aria-hidden="true"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <h2 className="font-heading text-base font-semibold text-ink">
                    {doc.title}
                  </h2>
                  <p className="text-xs text-ink-muted">
                    {doc.subject} · {doc.page_count}{" "}
                    {doc.page_count === 1 ? "page" : "pages"}
                  </p>
                </div>
                <Link
                  href={`/studio/${doc.id}`}
                  className="mt-auto inline-flex items-center gap-1.5 border-t border-border-subtle pt-3 text-xs font-medium text-primary hover:text-primary-hover hover:underline"
                >
                  <span>{translate(lang, "studio.openInStudio")}</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function StudioPage() {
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
      <StudioDocumentsList />
    </Suspense>
  );
}
