import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  GitFork,
  GraduationCap,
  Search,
  TrendingUp,
  UserCheck,
} from "lucide-react";
import { Badge, Card } from "@/components/ui";

const studentFeatures = [
  "Learn difficult concepts",
  "Explore interactive diagrams",
  "Ask AI Tutor questions",
  "Track learning progress",
  "Access saved lessons",
];

const teacherFeatures = [
  { icon: TrendingUp, text: "Access student doubt insights" },
  { icon: Search, text: "Understand misunderstood topics" },
  { icon: GitFork, text: "Explore similar-question clusters" },
  { icon: ClipboardCheck, text: "Discover suggested revision topics" },
];

export default function WelcomePage() {
  return (
    <div className="flex min-h-screen flex-col bg-surface">
      <header className="flex h-14 w-full items-center justify-between bg-sidebar px-4 text-on-sidebar sm:px-6">
        <div className="flex items-center gap-2.5">
          <span
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-control bg-primary font-heading text-sm font-bold text-white"
            aria-hidden="true"
          >
            A
          </span>
          <div className="flex flex-col leading-tight">
            <span className="font-heading text-[15px] font-semibold text-on-sidebar">
              ArthAI
            </span>
            <span className="text-[11px] text-sidebar-muted">
              STEM Visual Learning Studio
            </span>
          </div>
        </div>

      </header>

      <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col items-center justify-center px-4 py-12 sm:px-6">
        <div className="flex max-w-xl flex-col items-center gap-3 text-center">
          <Badge
            variant="primary"
            className="rounded-full px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.06em]"
          >
            Select your workspace
          </Badge>
          <h1 className="font-heading text-[28px] font-semibold tracking-tight text-ink sm:text-4xl">
            Welcome to ArthAI
          </h1>
          <p className="text-sm text-ink-muted sm:text-[15px]">
            Your intelligent companion for understanding, exploring and
            mastering STEM concepts.
          </p>
        </div>

        <div className="mt-8 grid w-full gap-6 md:grid-cols-2">
          <Card className="flex flex-col gap-5 p-6 sm:p-7">
            <div className="flex items-start justify-between gap-3">
              <span
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-control bg-highlight text-primary"
                aria-hidden="true"
              >
                <GraduationCap className="h-5 w-5" />
              </span>
              <Badge variant="primary" className="rounded-full px-2.5">
                Learner Workspace
              </Badge>
            </div>

            <div className="flex flex-col gap-1.5">
              <h2 className="font-heading text-xl font-semibold text-ink">
                Student
              </h2>
              <p className="text-sm leading-relaxed text-ink-muted">
                Built for engineering and science learners mastering visual
                systems and problem solving.
              </p>
            </div>

            <ul className="flex flex-1 flex-col gap-2.5 border-t border-border-subtle pt-4">
              {studentFeatures.map((feature) => (
                <li
                  key={feature}
                  className="flex items-center gap-2.5 text-sm text-ink"
                >
                  <CheckCircle2
                    className="h-4 w-4 shrink-0 text-primary"
                    aria-hidden="true"
                  />
                  <span>{feature}</span>
                </li>
              ))}
            </ul>

            <Link
              href="/login/student"
              className="mt-1 inline-flex h-11 w-full items-center justify-center gap-2 rounded-control bg-primary px-4 text-sm font-medium text-white transition-colors duration-150 hover:bg-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <span>Continue as Student</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </Card>

          <Card className="flex flex-col gap-5 p-6 sm:p-7">
            <div className="flex items-start justify-between gap-3">
              <span
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-control bg-sidebar text-on-sidebar"
                aria-hidden="true"
              >
                <UserCheck className="h-5 w-5" />
              </span>
              <Badge variant="navy" className="rounded-full px-2.5">
                Educator Workspace
              </Badge>
            </div>

            <div className="flex flex-col gap-1.5">
              <h2 className="font-heading text-xl font-semibold text-ink">
                Teacher
              </h2>
              <p className="text-sm leading-relaxed text-ink-muted">
                Designed for faculty and instructors to diagnose cohort
                misconceptions and plan targeted revision.
              </p>
            </div>

            <ul className="flex flex-1 flex-col gap-2.5 border-t border-border-subtle pt-4">
              {teacherFeatures.map(({ icon: Icon, text }) => (
                <li
                  key={text}
                  className="flex items-center gap-2.5 text-sm text-ink"
                >
                  <Icon
                    className="h-4 w-4 shrink-0 text-on-highlight"
                    aria-hidden="true"
                  />
                  <span>{text}</span>
                </li>
              ))}
            </ul>

            <Link
              href="/login/teacher"
              className="mt-1 inline-flex h-11 w-full items-center justify-center gap-2 rounded-control bg-sidebar px-4 text-sm font-medium text-on-sidebar transition-colors duration-150 hover:bg-navy-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <span>Continue as Teacher</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </Card>
        </div>
      </main>
    </div>
  );
}
