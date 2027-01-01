"use client";

import { useI18n } from "@/components/i18n/i18n-provider";
import { Button, Modal, Select } from "@/components/ui";
import type { SupportedLanguage } from "@/lib/ai/schemas";

const QUIZ_LANGUAGE_OPTIONS: Array<{ value: SupportedLanguage; label: string }> = [
  { value: "en", label: "English" },
  { value: "mr", label: "मराठी" },
  { value: "hi", label: "हिन्दी" },
  { value: "gu", label: "ગુજરાતી" },
  { value: "kn", label: "ಕನ್ನಡ" },
];

export interface QuizLanguageModalProps {
  open: boolean;
  onClose: () => void;
  language: SupportedLanguage;
  onLanguageChange: (language: SupportedLanguage) => void;
  difficulty?: "standard" | "harder";
  onDifficultyChange?: (difficulty: "standard" | "harder") => void;
  onConfirm: () => void;
  loading?: boolean;
}

export function QuizLanguageModal({
  open,
  onClose,
  language,
  onLanguageChange,
  difficulty = "standard",
  onDifficultyChange,
  onConfirm,
  loading = false,
}: QuizLanguageModalProps) {
  const { t } = useI18n();

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t("quiz.chooseLanguageTitle")}
      description={t("quiz.chooseLanguageDesc")}
      footer={
        <>
          <Button variant="outline" disabled={loading} onClick={onClose}>
            {t("common.cancel")}
          </Button>
          <Button variant="primary" loading={loading} onClick={onConfirm}>
            {loading ? t("common.creatingQuiz") : t("quiz.startQuiz")}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <Select
          label={t("quiz.languageLabel")}
          options={QUIZ_LANGUAGE_OPTIONS}
          value={language}
          disabled={loading}
          onChange={(event) =>
            onLanguageChange(event.target.value as SupportedLanguage)
          }
        />
        {onDifficultyChange && (
          <Select
            label="Difficulty"
            options={[
              { value: "standard", label: "Standard — core comprehension" },
              { value: "harder", label: "Harder — deeper application" },
            ]}
            value={difficulty}
            disabled={loading}
            onChange={(event) =>
              onDifficultyChange(event.target.value as "standard" | "harder")
            }
          />
        )}
      </div>
    </Modal>
  );
}
