import Link from "next/link";
import { AuthTopBar } from "@/components/layout";
import { Card } from "@/components/ui";
import { TeacherLoginForm } from "@/components/features/auth/teacher-login-form";

export default function TeacherLoginPage() {
  return (
    <div className="flex min-h-screen flex-col bg-surface">
      <AuthTopBar
        backHref="/"
        backLabel="Back to Role Selection"
        badgeLabel="Educator Portal"
      />

      <main className="flex flex-1 items-center justify-center px-4 py-12 sm:px-6">
        <Card className="w-full max-w-[420px] p-6 sm:p-8">
          <div className="mb-6 flex flex-col gap-3">
            <div className="flex items-center gap-2.5">
              <span
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-control bg-sidebar font-heading text-sm font-bold text-on-sidebar"
                aria-hidden="true"
              >
                A
              </span>
              <span className="font-heading text-[15px] font-semibold text-ink">
                ArthAI Educator
              </span>
            </div>

            <div className="flex flex-col gap-1">
              <h1 className="font-heading text-2xl font-semibold tracking-tight text-ink">
                Faculty sign in
              </h1>
              <p className="text-sm text-ink-muted">
                Access anonymized doubt clusters and topic insights. Teacher
                accounts require admin approval.
              </p>
            </div>
          </div>

          <TeacherLoginForm />

          <div className="mt-6 flex flex-col gap-2 border-t border-border-subtle pt-5 text-center text-xs text-ink-muted">
            <p>
              New faculty member?{" "}
              <Link
                href="/register/teacher"
                className="font-medium text-primary hover:text-primary-hover hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                Request a teacher account
              </Link>
            </p>
            <p>
              Are you a student?{" "}
              <Link
                href="/login/student"
                className="font-medium text-ink hover:underline"
              >
                Student login
              </Link>
            </p>
          </div>
        </Card>
      </main>
    </div>
  );
}
