import Link from "next/link";
import { AuthTopBar } from "@/components/layout";
import { Badge, Card } from "@/components/ui";
import { StudentRegisterForm } from "@/components/features/auth/student-register-form";

export default function StudentRegisterPage() {
  return (
    <div className="flex min-h-screen flex-col bg-surface">
      <AuthTopBar
        backHref="/login/student"
        backLabel="Back to Student Login"
        badgeLabel="Student Registration"
      />

      <main className="flex flex-1 items-center justify-center px-4 py-10 sm:px-6">
        <Card className="w-full max-w-[680px] p-6 sm:p-8">
          <div className="mb-6 flex flex-col gap-3">
            <div className="flex items-center gap-2.5">
              <span
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-control bg-primary font-heading text-sm font-bold text-white"
                aria-hidden="true"
              >
                A
              </span>
              <Badge variant="primary" className="rounded-full px-2.5">
                Learner Account
              </Badge>
            </div>

            <div className="flex flex-col gap-1">
              <h1 className="font-heading text-2xl font-semibold tracking-tight text-ink">
                Create Your Student Account
              </h1>
              <p className="text-sm text-ink-muted">
                Set up your personalized STEM study workspace and preferred
                explanation language.
              </p>
            </div>
          </div>

          <StudentRegisterForm />

          <div className="mt-6 border-t border-border-subtle pt-5 text-center text-xs text-ink-muted">
            Already have a student account?{" "}
            <Link
              href="/login/student"
              className="font-medium text-primary hover:text-primary-hover hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              Sign in here
            </Link>
          </div>
        </Card>
      </main>
    </div>
  );
}
