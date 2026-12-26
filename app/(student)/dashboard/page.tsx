import { Suspense } from "react";
import { DashboardView } from "@/components/features/dashboard/dashboard-view";
import { getCurrentStudentProfile } from "@/lib/supabase/profile";

async function DashboardWithUser() {
  const profile = await getCurrentStudentProfile();
  return <DashboardView firstName={profile?.firstName ?? "Student"} />;
}

export default function DashboardPage() {
  return (
    <Suspense fallback={<DashboardView firstName="Student" />}>
      <DashboardWithUser />
    </Suspense>
  );
}
