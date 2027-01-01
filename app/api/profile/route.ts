import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/api/auth";
import { ApiError, errorResponse } from "@/lib/api/errors";
import { parseJson } from "@/lib/api/validate";
import {
  EXPLANATION_LEVELS,
  SUPPORTED_LANGUAGES,
  type ExplanationLevel,
  type SupportedLanguage,
} from "@/lib/ai/schemas";
import {
  UI_LANG_COOKIE,
  UI_LANGUAGES,
  normalizeUiLanguage,
  type UiLanguage,
} from "@/lib/i18n";

const PLAYBACK_RATES = [0.75, 1, 1.25, 1.5, 1.75, 2] as const;

// Strictly allow ONLY these editable profile fields.
// `.strict()` rejects unexpected keys such as `role`, `teacher_approved`, or `id`.
const updateProfileSchema = z
  .object({
    fullName: z
      .string()
      .trim()
      .min(2, "Full name must be at least 2 characters.")
      .max(120, "Full name must be 120 characters or fewer."),
    institution: z.string().trim().max(160).nullable().optional(),
    branch: z.string().trim().max(120).nullable().optional(),
    semester: z.string().trim().max(80).nullable().optional(),
    preferredLanguage: z.enum(SUPPORTED_LANGUAGES),
    uiLanguage: z.enum(UI_LANGUAGES).optional(),
    spokenLanguage: z.enum(SUPPORTED_LANGUAGES).optional(),
    explanationLevel: z.enum(EXPLANATION_LEVELS).optional(),
    playbackRate: z
      .number()
      .refine((v) => PLAYBACK_RATES.includes(v as (typeof PLAYBACK_RATES)[number]), {
        message: "Unsupported playback speed.",
      })
      .optional(),
  })
  .strict();

function normalizeLang(value: unknown): SupportedLanguage {
  return SUPPORTED_LANGUAGES.includes(value as SupportedLanguage)
    ? (value as SupportedLanguage)
    : "en";
}

function normalizeLevel(value: unknown): ExplanationLevel {
  return EXPLANATION_LEVELS.includes(value as ExplanationLevel)
    ? (value as ExplanationLevel)
    : "simple";
}

function normalizePlaybackRate(value: unknown): number {
  const num = typeof value === "string" ? Number(value) : value;
  return typeof num === "number" &&
    PLAYBACK_RATES.includes(num as (typeof PLAYBACK_RATES)[number])
    ? num
    : 1;
}

function isMissingColumnError(
  error: { code?: string; message?: string } | null,
  columnNames: string[]
): boolean {
  if (!error) return false;
  const msg = (error.message ?? "").toLowerCase();
  if (error.code !== "42703" && error.code !== "PGRST204") return false;
  return columnNames.some((col) => msg.includes(col.toLowerCase()));
}

function isMissingUiLanguageColumn(error: { code?: string; message?: string } | null): boolean {
  return isMissingColumnError(error, ["ui_language"]);
}

function isMissingPreferenceColumn(error: { code?: string; message?: string } | null): boolean {
  return isMissingColumnError(error, [
    "spoken_language",
    "explanation_level",
    "playback_rate",
  ]);
}

export async function GET() {
  try {
    const { supabase, user } = await requireUser();
    const cookieStore = await cookies();
    const cookieUiLang: UiLanguage = normalizeUiLanguage(
      cookieStore.get(UI_LANG_COOKIE)?.value
    );

    let profile: Record<string, unknown> | null = null;
    let hasUiLanguageColumn = true;
    let hasPreferencesColumns = true;

    const primary = await supabase
      .from("profiles")
      .select(
        "full_name, institution, branch, semester, preferred_language, ui_language, spoken_language, explanation_level, playback_rate, role"
      )
      .eq("id", user.id)
      .maybeSingle();

    if (
      primary.error &&
      (isMissingPreferenceColumn(primary.error) || isMissingUiLanguageColumn(primary.error))
    ) {
      hasPreferencesColumns = false;
      const mid = await supabase
        .from("profiles")
        .select(
          "full_name, institution, branch, semester, preferred_language, ui_language, role"
        )
        .eq("id", user.id)
        .maybeSingle();

      if (mid.error && isMissingUiLanguageColumn(mid.error)) {
        hasUiLanguageColumn = false;
        const fallback = await supabase
          .from("profiles")
          .select(
            "full_name, institution, branch, semester, preferred_language, role"
          )
          .eq("id", user.id)
          .maybeSingle();

        if (fallback.error) {
          console.error("Failed to load profile:", fallback.error);
          throw new ApiError("SERVER", "Could not load your profile.", true);
        }
        profile = fallback.data as Record<string, unknown> | null;
      } else if (mid.error) {
        console.error("Failed to load profile:", mid.error);
        throw new ApiError("SERVER", "Could not load your profile.", true);
      } else {
        profile = mid.data as Record<string, unknown> | null;
      }
    } else if (primary.error) {
      console.error("Failed to load profile:", primary.error);
      throw new ApiError("SERVER", "Could not load your profile.", true);
    } else {
      profile = primary.data as Record<string, unknown> | null;
    }

    if (!profile) {
      throw new ApiError(
        "NOT_FOUND",
        "Your profile record was not found. Please contact support.",
        false
      );
    }

    const dbUiLang = hasUiLanguageColumn ? profile.ui_language : undefined;
    const uiLanguage: UiLanguage =
      typeof dbUiLang === "string"
        ? normalizeUiLanguage(dbUiLang)
        : cookieUiLang;
    const preferredLanguage = normalizeLang(profile.preferred_language);
    const spokenLanguage = hasPreferencesColumns
      ? normalizeLang(profile.spoken_language ?? preferredLanguage)
      : preferredLanguage;
    const explanationLevel = hasPreferencesColumns
      ? normalizeLevel(profile.explanation_level)
      : "simple";
    const playbackRate = hasPreferencesColumns
      ? normalizePlaybackRate(profile.playback_rate)
      : 1;

    return NextResponse.json({
      fullName: (profile.full_name as string | null) ?? "",
      institution: (profile.institution as string | null) ?? "",
      branch: (profile.branch as string | null) ?? "Computer Engineering",
      semester: (profile.semester as string | null) ?? "",
      preferredLanguage,
      spokenLanguage,
      explanationLevel,
      playbackRate,
      preferencesColumnsAvailable: hasPreferencesColumns,
      uiLanguage,
      uiLanguageColumnAvailable: hasUiLanguageColumn,
      role: (profile.role as string | null) ?? "student",
      email: user.email ?? "",
    });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const { supabase, user } = await requireUser();
    const body = await parseJson(request, updateProfileSchema);

    // Explicitly build the update object picking ONLY allowed fields.
    // Never allow changing `role`, `teacher_approved`, or another user's row.
    const basePayload = {
      full_name: body.fullName,
      institution: body.institution ? body.institution : null,
      branch: body.branch ? body.branch : null,
      semester: body.semester ? body.semester : null,
      preferred_language: body.preferredLanguage,
    };

    const withUiPayload =
      body.uiLanguage !== undefined
        ? { ...basePayload, ui_language: body.uiLanguage }
        : basePayload;

    const fullPayload: Record<string, unknown> = { ...withUiPayload };
    if (body.spokenLanguage !== undefined) {
      fullPayload.spoken_language = body.spokenLanguage;
    }
    if (body.explanationLevel !== undefined) {
      fullPayload.explanation_level = body.explanationLevel;
    }
    if (body.playbackRate !== undefined) {
      fullPayload.playback_rate = body.playbackRate;
    }

    const wantsNewPrefs =
      body.spokenLanguage !== undefined ||
      body.explanationLevel !== undefined ||
      body.playbackRate !== undefined;

    let updated: Record<string, unknown> | null = null;
    let uiLanguageDbSaved = true;
    let spokenAndLevelDbSaved = true;

    const primary = await supabase
      .from("profiles")
      .update(fullPayload)
      .eq("id", user.id)
      .select(
        "id, full_name, institution, branch, semester, preferred_language, ui_language, spoken_language, explanation_level, playback_rate, role"
      )
      .maybeSingle();

    if (
      primary.error &&
      (isMissingPreferenceColumn(primary.error) || isMissingUiLanguageColumn(primary.error))
    ) {
      spokenAndLevelDbSaved = !wantsNewPrefs;
      const mid = await supabase
        .from("profiles")
        .update(withUiPayload)
        .eq("id", user.id)
        .select(
          "id, full_name, institution, branch, semester, preferred_language, ui_language, role"
        )
        .maybeSingle();

      if (mid.error && isMissingUiLanguageColumn(mid.error)) {
        uiLanguageDbSaved = body.uiLanguage === undefined;
        const fallback = await supabase
          .from("profiles")
          .update(basePayload)
          .eq("id", user.id)
          .select(
            "id, full_name, institution, branch, semester, preferred_language, role"
          )
          .maybeSingle();

        if (fallback.error) {
          console.error("Failed to update profile:", fallback.error);
          throw new ApiError("SERVER", "Could not save your settings.", true);
        }
        updated = fallback.data as Record<string, unknown> | null;
      } else if (mid.error) {
        console.error("Failed to update profile:", mid.error);
        throw new ApiError("SERVER", "Could not save your settings.", true);
      } else {
        updated = mid.data as Record<string, unknown> | null;
      }
    } else if (primary.error) {
      console.error("Failed to update profile:", primary.error);
      throw new ApiError("SERVER", "Could not save your settings.", true);
    } else {
      updated = primary.data as Record<string, unknown> | null;
    }

    if (!updated) {
      throw new ApiError(
        "NOT_FOUND",
        "Your profile record was not found. Changes were not saved.",
        false
      );
    }

    const cookieStore = await cookies();
    const fallbackUiLang = normalizeUiLanguage(
      cookieStore.get(UI_LANG_COOKIE)?.value
    );
    const uiLanguage = normalizeUiLanguage(
      body.uiLanguage ?? updated.ui_language ?? fallbackUiLang
    );
    const preferredLanguage = normalizeLang(updated.preferred_language);

    const response = NextResponse.json({
      fullName: (updated.full_name as string | null) ?? "",
      institution: (updated.institution as string | null) ?? "",
      branch: (updated.branch as string | null) ?? "",
      semester: (updated.semester as string | null) ?? "",
      preferredLanguage,
      spokenLanguage: normalizeLang(
        updated.spoken_language ?? body.spokenLanguage ?? preferredLanguage
      ),
      explanationLevel: normalizeLevel(
        updated.explanation_level ?? body.explanationLevel
      ),
      playbackRate: normalizePlaybackRate(
        updated.playback_rate ?? body.playbackRate
      ),
      uiLanguage,
      uiLanguageDbSaved,
      spokenAndLevelDbSaved,
      role: (updated.role as string | null) ?? "student",
    });

    if (body.uiLanguage !== undefined) {
      response.cookies.set(UI_LANG_COOKIE, uiLanguage, {
        path: "/",
        maxAge: 31536000,
        sameSite: "lax",
      });
    }

    return response;
  } catch (error) {
    return errorResponse(error);
  }
}
