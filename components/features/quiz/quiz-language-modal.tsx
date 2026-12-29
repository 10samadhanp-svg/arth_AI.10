"use client";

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
  onConfirm: () => void;
  loading?: boolean;
}

export function QuizLanguageModal({
  open,
  onClose,
  language,
  onLanguageChange,
  onConfirm,
  loading = false,
}: QuizLanguageModalProps) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Choose quiz language"
      description="Questions, options, and explanations will be written in this language's script. Technical terms like ALU can stay in English."
      footer={
        <>
          <Button variant="outline" disabled={loading} onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" loading={loading} onClick={onConfirm}>
            {loading ? "Creating quiz..." : "Start quiz"}
          </Button>
        </>
      }
    >
      <Select
        label="Quiz language"
        options={QUIZ_LANGUAGE_OPTIONS}
        value={language}
        disabled={loading}
        onChange={(event) =>
          onLanguageChange(event.target.value as SupportedLanguage)
        }
      />
    </Modal>
  );
}
