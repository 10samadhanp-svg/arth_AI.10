import { createClient } from "./server";
import { normalizeUiLanguage, type UiLanguage } from "@/lib/i18n";

export interface StudentProfileSummary {
  id: string;
  fullName: string;
  firstName: string;
  initials: string;
  subtitle: string;
  uiLanguage?: UiLanguage;
}

function getInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "ST";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export async function getCurrentStudentProfile(): Promise<StudentProfileSummary | null> {
  const supabase = await createClient();
  if (!supabase) return null;

  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) return null;

  let profile: Record<string, unknown> | null = null;
  let uiLanguage: UiLanguage | undefined;

  const primary = await supabase
    .from("profiles")
    .select("full_name, branch, semester, ui_language")
    .eq("id", user.id)
    .maybeSingle();

  if (
    primary.error &&
    (primary.error.code === "42703" || primary.error.code === "PGRST204") &&
    (primary.error.message ?? "").toLowerCase().includes("ui_language")
  ) {
    const fallback = await supabase
      .from("profiles")
      .select("full_name, branch, semester")
      .eq("id", user.id)
      .maybeSingle();
    profile = fallback.data as Record<string, unknown> | null;
  } else {
    profile = primary.data as Record<string, unknown> | null;
    if (typeof profile?.ui_language === "string") {
      uiLanguage = normalizeUiLanguage(profile.ui_language);
    }
  }

  const meta = user.user_metadata as Record<string, unknown> | undefined;
  const metaName =
    typeof meta?.full_name === "string" ? meta.full_name.trim() : "";
  const metaBranch =
    typeof meta?.branch === "string" ? meta.branch.trim() : "";
  const metaSemester =
    typeof meta?.semester === "string" ? meta.semester.trim() : "";

  const fallbackEmailName = user.email?.split("@")[0]?.trim() ?? "Student";
  const fullName =
    (typeof profile?.full_name === "string" && profile.full_name.trim()) ||
    metaName ||
    fallbackEmailName;

  const branch =
    (typeof profile?.branch === "string" && profile.branch.trim()) ||
    metaBranch ||
    "Computer Engineering";

  const semester =
    (typeof profile?.semester === "string" && profile.semester.trim()) ||
    metaSemester ||
    "";

  const firstName = fullName.split(/\s+/)[0] || fullName;
  const subtitle = semester ? `${branch} · ${semester}` : branch;

  return {
    id: user.id,
    fullName,
    firstName,
    initials: getInitials(fullName),
    subtitle,
    uiLanguage,
  };
}
