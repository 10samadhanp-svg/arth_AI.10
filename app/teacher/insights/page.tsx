import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Clock, ShieldAlert } from "lucide-react";
import { Badge, Card } from "@/components/ui";
import { LogoutButton } from "@/components/features/auth/logout-button";
import { InsightsView } from "@/components/features/teacher/insights-view";
import { TeacherTour } from "@/components/tour/teacher-tour";
import { createClient } from "@/lib/supabase/server";

async function TeacherInsightsLoader() {
  const supabase = await createClient();
  if (!supabase) {
    redirect("/login/teacher");
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    redirect("/login/teacher");
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("role, teacher_approved")
    .eq("id", user.id)
    .maybeSingle();

  // Case 1: Not a teacher (e.g. student account) -> blocked
  if (!profile || profile.role !== "teacher") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-surface px-4">
        <Card className="flex max-w-md flex-col items-center gap-3 p-8 text-center">
          <ShieldAlert className="h-9 w-9 text-error" aria-hidden="true" />
          <h1 className="font-heading text-xl font-semibold text-ink">
            Access denied
          </h1>
          <p className="text-sm text-ink-muted">
            Teacher Insights are restricted to approved faculty accounts.
            Student accounts cannot open this page.
          </p>
          <div className="mt-2 flex flex-wrap justify-center gap-2">
            <Link
              href="/dashboard"
              className="inline-flex h-10 items-center rounded-control bg-primary px-4 text-sm font-medium text-white hover:bg-primary-hover"
            >
              Back to Student Dashboard
            </Link>
          </div>
        </Card>
      </div>
    );
  }

  // Case 2: Teacher account exists but is NOT yet approved -> waiting for approval
  if (profile.teacher_approved !== true) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-surface px-4">
        <Card className="flex max-w-md flex-col items-center gap-3 p-8 text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-warning-bg text-warning">
            <Clock className="h-6 w-6" aria-hidden="true" />
          </span>
          <Badge variant="warning">Waiting for approval</Badge>
          <h1 className="font-heading text-xl font-semibold text-ink">
            Your teacher account is waiting for approval
          </h1>
          <p className="text-sm text-ink-muted">
            An administrator must approve your faculty account before you can
            view anonymized student doubt insights. You cannot approve your own
            account.
          </p>
          <div className="mt-3 w-full max-w-[200px] rounded-control bg-sidebar p-1">
            <LogoutButton />
          </div>
        </Card>
      </div>
    );
  }

  // Case 3: Approved teacher -> show insights + teacher-specific guided tour
  return (
    <>
      <InsightsView />
      <TeacherTour />
    </>
  );
}

export default function TeacherInsightsPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-surface px-4 py-8">
          <div className="mx-auto max-w-6xl animate-pulse space-y-4">
            <div className="h-24 rounded-card border border-border-subtle bg-card" />
            <div className="h-52 rounded-card border border-border-subtle bg-card" />
          </div>
        </div>
      }
    >
      <TeacherInsightsLoader />
    </Suspense>
  );
}
