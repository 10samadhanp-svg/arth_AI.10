import { Suspense, type ReactNode } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/layout";
import { LogoutButton } from "@/components/features/auth/logout-button";
import { I18nProvider } from "@/components/i18n/i18n-provider";
import { TourProvider } from "@/components/tour/tour-provider";
import { LearningSyncProvider } from "@/components/learning/learning-sync-provider";
import { FloatingAudioDock } from "@/components/learning/floating-audio-dock";
import { UI_LANG_COOKIE, normalizeUiLanguage } from "@/lib/i18n";
import { getCurrentStudentProfile } from "@/lib/supabase/profile";
import { connection } from "next/server";

async function StudentShell({ children }: { children: ReactNode }) {
  await connection();
  const profile = await getCurrentStudentProfile();
  if (!profile) {
    redirect("/login/student");
  }

  const cookieStore = await cookies();
  const cookieLang = cookieStore.get(UI_LANG_COOKIE)?.value;
  const uiLanguage = cookieLang
    ? normalizeUiLanguage(cookieLang)
    : (profile.uiLanguage ?? "en");

  return (
    <I18nProvider initialLanguage={uiLanguage}>
      <LearningSyncProvider>
        <TourProvider>
          <AppShell
            user={{
              name: profile.fullName,
              subtitle: profile.subtitle,
              initials: profile.initials,
            }}
            logoutSlot={<LogoutButton />}
            className="pb-28"
          >
            {children}
          </AppShell>
          <FloatingAudioDock />
        </TourProvider>
      </LearningSyncProvider>
    </I18nProvider>
  );
}

function StudentShellFallback() {
  return (
    <div className="flex min-h-screen w-full bg-surface">
      <div className="hidden w-[248px] shrink-0 bg-sidebar lg:block" />
      <main className="flex-1 px-4 py-6 sm:px-6 lg:px-7">
        <div className="mx-auto max-w-6xl animate-pulse space-y-4">
          <div className="h-8 w-56 rounded-control bg-surface-muted" />
          <div className="h-64 rounded-card bg-card border border-border-subtle" />
        </div>
      </main>
    </div>
  );
}

export default function StudentLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<StudentShellFallback />}>
      <StudentShell>{children}</StudentShell>
    </Suspense>
  );
}
