"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, CheckCircle2, HelpCircle, RotateCcw, Settings as SettingsIcon } from "lucide-react";
import { useI18n } from "@/components/i18n/i18n-provider";
import { useTour } from "@/components/tour/tour-provider";
import { STUDENT_REPLAY_PAGES } from "@/lib/tour/steps";
import { Badge, Button, Card, Select, TextField } from "@/components/ui";
import {
  EXPLANATION_LEVELS,
  LANGUAGE_LABELS,
  SUPPORTED_LANGUAGES,
  type ExplanationLevel,
  type SupportedLanguage,
} from "@/lib/ai/schemas";
import {
  UI_LANGUAGE_LABELS,
  UI_LANGUAGES,
  type UiLanguage,
} from "@/lib/i18n";

const BRANCH_OPTIONS = [
  { value: "Computer Engineering", label: "Computer Engineering" },
  { value: "Information Technology", label: "Information Technology" },
  {
    value: "Electronics & Telecommunication (ECE)",
    label: "Electronics & Telecommunication (ECE)",
  },
  { value: "Electrical Engineering", label: "Electrical Engineering" },
  { value: "Mechanical Engineering", label: "Mechanical Engineering" },
  { value: "Civil Engineering", label: "Civil Engineering" },
  { value: "Other", label: "Other" },
];

const SEMESTER_OPTIONS = [
  { value: "", label: "Select semester / level" },
  { value: "Semester 1", label: "Undergraduate · Semester 1" },
  { value: "Semester 2", label: "Undergraduate · Semester 2" },
  { value: "Semester 3", label: "Undergraduate · Semester 3" },
  { value: "Semester 4", label: "Undergraduate · Semester 4" },
  { value: "Semester 5", label: "Undergraduate · Semester 5" },
  { value: "Semester 6", label: "Undergraduate · Semester 6" },
  { value: "Semester 7", label: "Undergraduate · Semester 7" },
  { value: "Semester 8", label: "Undergraduate · Semester 8" },
  { value: "Diploma / Other", label: "Diploma / Other" },
];

const LANGUAGE_OPTIONS = SUPPORTED_LANGUAGES.map((code) => {
  const meta = LANGUAGE_LABELS[code];
  return {
    value: code,
    label: meta.beta ? `${meta.native} — Beta` : meta.native,
  };
});

const UI_LANGUAGE_OPTIONS = UI_LANGUAGES.map((code) => ({
  value: code,
  label: UI_LANGUAGE_LABELS[code],
}));

interface ProfilePayload {
  fullName: string;
  institution: string;
  branch: string;
  semester: string;
  preferredLanguage: SupportedLanguage;
  spokenLanguage?: SupportedLanguage;
  explanationLevel?: ExplanationLevel;
  preferencesColumnsAvailable?: boolean;
  spokenAndLevelDbSaved?: boolean;
  uiLanguage?: UiLanguage;
  uiLanguageDbSaved?: boolean;
  role: string;
  email: string;
}

export function SettingsView() {
  const router = useRouter();
  const { uiLanguage: activeUiLang, setUiLanguage, t } = useI18n();
  const { replayAll, replayTour } = useTour();
  const [tourNotice, setTourNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [fullName, setFullName] = useState("");
  const [institution, setInstitution] = useState("");
  const [branch, setBranch] = useState("Computer Engineering");
  const [semester, setSemester] = useState("");
  const [preferredLanguage, setPreferredLanguage] =
    useState<SupportedLanguage>("en");
  const [spokenLanguage, setSpokenLanguage] =
    useState<SupportedLanguage>("en");
  const [explanationLevel, setExplanationLevel] =
    useState<ExplanationLevel>("simple");
  const [preferencesMigrationNeeded, setPreferencesMigrationNeeded] =
    useState(false);
  const [uiLanguage, setSelectedUiLanguage] = useState<UiLanguage>(activeUiLang);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("student");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/profile")
      .then(async (res) => {
        const json = (await res.json().catch(() => ({}))) as ProfilePayload & {
          error?: { message?: string };
        };
        if (!res.ok) {
          throw new Error(json.error?.message ?? "Could not load your profile.");
        }
        return json;
      })
      .then((profile) => {
        if (!active) return;
        setFullName(profile.fullName ?? "");
        setInstitution(profile.institution ?? "");
        setBranch(profile.branch || "Computer Engineering");
        setSemester(profile.semester ?? "");
        setPreferredLanguage(profile.preferredLanguage ?? "en");
        setSpokenLanguage(
          profile.spokenLanguage ?? profile.preferredLanguage ?? "en"
        );
        setExplanationLevel(profile.explanationLevel ?? "simple");
        setPreferencesMigrationNeeded(
          profile.preferencesColumnsAvailable === false
        );
        if (profile.uiLanguage) {
          setSelectedUiLanguage(profile.uiLanguage);
        }
        setEmail(profile.email ?? "");
        setRole(profile.role ?? "student");
      })
      .catch((err: unknown) => {
        if (active) {
          setErrorMsg(
            err instanceof Error ? err.message : "Could not load your profile."
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMsg(null);
    setSavedMsg(null);

    const trimmedName = fullName.trim();
    if (trimmedName.length < 2) {
      setErrorMsg(t("settings.nameValidation"));
      return;
    }

    setSaving(true);
    setUiLanguage(uiLanguage);
    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: trimmedName,
          institution: institution.trim() || null,
          branch: branch.trim() || null,
          semester: semester.trim() || null,
          preferredLanguage,
          spokenLanguage,
          explanationLevel,
          uiLanguage,
        }),
      });

      const json = (await res.json().catch(() => ({}))) as ProfilePayload & {
        error?: { message?: string };
      };

      if (!res.ok) {
        setErrorMsg(json.error?.message ?? t("settings.saveError"));
        return;
      }

      setFullName(json.fullName ?? trimmedName);
      setInstitution(json.institution ?? "");
      setBranch(json.branch ?? branch);
      setSemester(json.semester ?? "");
      setPreferredLanguage(json.preferredLanguage ?? preferredLanguage);
      if (json.spokenLanguage) {
        setSpokenLanguage(json.spokenLanguage);
      }
      if (json.explanationLevel) {
        setExplanationLevel(json.explanationLevel);
      }
      if (json.spokenAndLevelDbSaved === false) {
        setPreferencesMigrationNeeded(true);
      } else if (json.spokenAndLevelDbSaved === true) {
        setPreferencesMigrationNeeded(false);
      }
      if (json.uiLanguage) {
        setSelectedUiLanguage(json.uiLanguage);
        setUiLanguage(json.uiLanguage);
      }
      setSavedMsg(
        json.spokenAndLevelDbSaved === false
          ? t("settings.preferencesSavedFallback")
          : json.uiLanguageDbSaved === false
            ? t("settings.savedCookieOnly")
            : t("settings.savedMessage")
      );
      router.refresh();
    } catch {
      setErrorMsg(t("common.networkError"));
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto w-full max-w-3xl animate-pulse space-y-4">
        <div className="h-20 rounded-card border border-border-subtle bg-card" />
        <div className="h-80 rounded-card border border-border-subtle bg-card" />
      </div>
    );
  }

  // Ensure a custom saved branch still appears cleanly in the dropdown
  const branchOptions = BRANCH_OPTIONS.some((opt) => opt.value === branch)
    ? BRANCH_OPTIONS
    : [{ value: branch, label: branch }, ...BRANCH_OPTIONS];

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2.5">
            <span
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-control bg-primary text-white"
              aria-hidden="true"
            >
              <SettingsIcon className="h-4 w-4" />
            </span>
            <h1 className="font-heading text-2xl font-semibold tracking-tight text-ink">
              {t("settings.title")}
            </h1>
            <Badge variant="neutral" className="capitalize">
              {role}
            </Badge>
          </div>
          <p className="text-sm text-ink-muted">
            {t("settings.subtitle")}
          </p>
        </div>
      </div>

      <Card className="p-6">
        <form onSubmit={handleSubmit} className="flex flex-col gap-5">
          {errorMsg && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-control border border-error/30 bg-error-bg px-4 py-3 text-xs font-medium text-error"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{errorMsg}</span>
            </div>
          )}

          {savedMsg && (
            <div
              role="status"
              aria-live="polite"
              className="flex items-start gap-2 rounded-control border border-success/30 bg-success-bg px-4 py-3 text-xs font-medium text-success"
            >
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{savedMsg}</span>
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <TextField
              name="fullName"
              label={t("settings.fullName")}
              required
              maxLength={120}
              value={fullName}
              placeholder={t("settings.fullNamePlaceholder")}
              onChange={(event) => {
                setFullName(event.target.value);
                setSavedMsg(null);
              }}
            />

            <TextField
              name="email"
              label={t("settings.emailReadOnly")}
              value={email}
              disabled
              helperText={t("settings.emailHelper")}
            />

            <TextField
              name="institution"
              label={t("settings.institution")}
              maxLength={160}
              value={institution}
              placeholder={t("settings.institutionPlaceholder")}
              onChange={(event) => {
                setInstitution(event.target.value);
                setSavedMsg(null);
              }}
            />

            <Select
              name="branch"
              label={t("settings.branch")}
              options={branchOptions}
              value={branch}
              onChange={(event) => {
                setBranch(event.target.value);
                setSavedMsg(null);
              }}
            />

            <Select
              name="semester"
              label={t("settings.semester")}
              options={SEMESTER_OPTIONS}
              value={semester}
              onChange={(event) => {
                setSemester(event.target.value);
                setSavedMsg(null);
              }}
            />

            <Select
              name="uiLanguage"
              label={t("settings.uiLanguage")}
              options={UI_LANGUAGE_OPTIONS}
              value={uiLanguage}
              helperText={t("settings.uiLanguageHelper")}
              onChange={(event) => {
                const next = event.target.value as UiLanguage;
                setSelectedUiLanguage(next);
                setUiLanguage(next);
                setSavedMsg(null);
              }}
            />

            <Select
              name="preferredLanguage"
              label={t("settings.explanationLanguage")}
              options={LANGUAGE_OPTIONS}
              value={preferredLanguage}
              helperText={t("settings.explanationLanguageHelper")}
              onChange={(event) => {
                setPreferredLanguage(event.target.value as SupportedLanguage);
                setSavedMsg(null);
              }}
            />

            <Select
              name="spokenLanguage"
              label={t("settings.spokenLanguage")}
              options={LANGUAGE_OPTIONS}
              value={spokenLanguage}
              helperText={t("settings.spokenLanguageHelper")}
              onChange={(event) => {
                setSpokenLanguage(event.target.value as SupportedLanguage);
                setSavedMsg(null);
              }}
            />

            <Select
              name="explanationLevel"
              label={t("settings.explanationLevel")}
              options={EXPLANATION_LEVELS.map((lvl) => ({
                value: lvl,
                label:
                  lvl === "simple"
                    ? t("settings.levelSimple")
                    : lvl === "standard"
                      ? t("settings.levelStandard")
                      : t("settings.levelTechnical"),
              }))}
              value={explanationLevel}
              helperText={t("settings.explanationLevelHelper")}
              onChange={(event) => {
                setExplanationLevel(event.target.value as ExplanationLevel);
                setSavedMsg(null);
              }}
            />
          </div>

          {preferencesMigrationNeeded && (
            <p className="rounded-control border border-warning/30 bg-warning-bg px-3.5 py-2 text-xs text-warning">
              {t("settings.preferencesMigrationNotice")}
            </p>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border-subtle pt-4">
            <p className="text-xs text-ink-muted">
              {t("settings.roleNotice")}
            </p>
            <Button
              type="submit"
              variant="primary"
              loading={saving}
              className="h-10 px-5"
            >
              {saving ? t("common.saving") : t("settings.saveChanges")}
            </Button>
          </div>
        </form>
      </Card>

      {/* Help and guide: replay welcome + sidebar or any single page tour */}
      <Card id="help-and-guide" className="flex flex-col gap-4 p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex flex-col gap-1">
            <div className="flex items-center gap-2">
              <HelpCircle className="h-4 w-4 text-primary" aria-hidden="true" />
              <h2 className="font-heading text-base font-semibold text-ink">
                {t("tour.helpTitle")}
              </h2>
            </div>
            <p className="text-xs text-ink-muted">{t("tour.helpDesc")}</p>
          </div>
          <Button
            variant="primary"
            onClick={() => {
              setTourNotice(t("tour.replayedMsg"));
              void replayAll();
            }}
            className="h-9 px-3.5 text-xs"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t("tour.replayAll")}</span>
          </Button>
        </div>

        {tourNotice && (
          <p role="status" className="text-xs font-medium text-primary">
            {tourNotice}
          </p>
        )}

        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {STUDENT_REPLAY_PAGES.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => {
                setTourNotice(t("tour.replayedMsg"));
                void replayTour(item.key, item.href);
              }}
              className="flex items-center justify-between gap-2 rounded-control border border-border-subtle bg-surface px-3 py-2 text-left text-xs font-medium text-ink cursor-pointer transition-colors hover:border-primary hover:bg-highlight focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary"
            >
              <span className="truncate">{t(item.labelKey)}</span>
              <span className="shrink-0 text-[11px] font-semibold text-primary">
                {t("tour.replayPage")}
              </span>
            </button>
          ))}
        </div>
      </Card>
    </div>
  );
}
