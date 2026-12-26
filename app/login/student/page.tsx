import Link from "next/link";
import { AuthTopBar } from "@/components/layout";
import { Card } from "@/components/ui";
import { StudentLoginForm } from "@/components/features/auth/student-login-form";

export default function StudentLoginPage() {
  return (
    <div className="flex min-h-screen flex-col bg-surface">
      <AuthTopBar
        backHref="/"
        backLabel="Back to Role Selection"
        badgeLabel="Student Portal"
      />

      <main className="flex flex-1 items-center justify-center px-4 py-12 sm:px-6">
        <Card className="w-full max-w-[420px] p-6 sm:p-8">
          <div className="mb-6 flex flex-col gap-3">
            <div className="flex items-center gap-2.5">
              <span
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-control bg-primary font-heading text-sm font-bold text-white"
                aria-hidden="true"
              >
                A
              </span>
              <span className="font-heading text-[15px] font-semibold text-ink">
                ArthAI
              </span>
            </div>

            <div className="flex flex-col gap-1">
              <h1 className="font-heading text-2xl font-semibold tracking-tight text-ink">
                Welcome back
              </h1>
              <p className="text-sm text-ink-muted">
                Sign in to your student account to continue your visual STEM
                lessons.
              </p>
            </div>
          </div>

          <StudentLoginForm />

          <div className="mt-6 border-t border-border-subtle pt-5 text-center text-xs text-ink-muted">
            New to ArthAI?{" "}
            <Link
              href="/register/student"
              className="font-medium text-primary hover:text-primary-hover hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              Create a student account
            </Link>
          </div>
        </Card>
      </main>
    </div>
  );
}
