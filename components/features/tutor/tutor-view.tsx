"use client";

import { useState, type FormEvent } from "react";
import { CheckCircle2, HelpCircle, Plus, Send } from "lucide-react";
import { Badge, Button, Card, Select } from "@/components/ui";
import {
  STUDIO_LANGUAGES,
  TUTOR_CHECK_QUESTION,
  TUTOR_INITIAL_ANSWER,
  TUTOR_INITIAL_QUESTION,
  TUTOR_SUGGESTIONS,
  type DemoLanguage,
  type TutorMessage,
} from "@/lib/demo-data";

interface ConversationTurn {
  id: string;
  question: string;
  answer: TutorMessage;
}

export function TutorView() {
  const [language, setLanguage] = useState<DemoLanguage>("en");
  const [simplerMode, setSimplerMode] = useState(false);
  const [composer, setComposer] = useState("");
  const [selectedChoice, setSelectedChoice] = useState<string | null>(null);
  const [extraTurns, setExtraTurns] = useState<ConversationTurn[]>([]);

  const initialAnswer =
    language === "mr"
      ? TUTOR_INITIAL_ANSWER.mr
      : simplerMode
        ? TUTOR_INITIAL_ANSWER.simple
        : TUTOR_INITIAL_ANSWER.en;

  const selectedOption = TUTOR_CHECK_QUESTION.options.find(
    (opt) => opt.label === selectedChoice
  );

  const handleReset = () => {
    setExtraTurns([]);
    setSimplerMode(false);
    setSelectedChoice(null);
    setComposer("");
  };

  const handleAsk = (text: string, preset?: TutorMessage) => {
    const trimmed = text.trim();
    if (!trimmed) return;

    const reply: TutorMessage =
      preset ?? {
        id: `demo-${extraTurns.length + 1}`,
        role: "tutor",
        topic: "CPU Architecture (Demo)",
        sections: [
          {
            heading: "Demo response",
            body: `In Stage 2C this tutor runs on demo data. Your question ("${trimmed}") will be answered using your uploaded Computer Engineering PDF once Stage 7 connects Gemini.`,
          },
        ],
        note: "Try the suggested chips above for full sample explanations.",
      };

    setExtraTurns((prev) => [
      ...prev,
      { id: `${Date.now()}`, question: trimmed, answer: reply },
    ]);
    setComposer("");
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    handleAsk(composer);
  };

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-5">
      {/* Header card */}
      <Card className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-heading text-2xl font-semibold tracking-tight text-ink">
              AI Tutor
            </h1>
            <Badge variant="primary">Computer Organization</Badge>
            <Badge variant="neutral">Topic: CPU Architecture</Badge>
            <Badge variant="warning">Demo data</Badge>
          </div>
          <p className="text-sm text-ink-muted">
            Structured step-by-step explanations with examples and quick
            understanding checks.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="w-40">
            <Select
              label="Language"
              options={STUDIO_LANGUAGES}
              value={language}
              onChange={(event) => {
                setLanguage(event.target.value === "mr" ? "mr" : "en");
                setSimplerMode(false);
              }}
              className="h-10"
            />
          </div>
          <Button
            variant="primary"
            className="mt-6 h-10 px-4"
            onClick={handleReset}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>New Conversation</span>
          </Button>
        </div>
      </Card>

      {/* Main starter question bubble */}
      <div className="ml-auto max-w-2xl rounded-card bg-sidebar px-5 py-3.5 text-sm leading-relaxed text-on-sidebar">
        {TUTOR_INITIAL_QUESTION}
      </div>

      {/* Structured tutor answer card */}
      <Card className="flex flex-col gap-5 p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-control bg-primary font-heading text-sm font-bold text-white"
              aria-hidden="true"
            >
              A
            </span>
            <h2 className="font-heading text-base font-semibold text-ink">
              ArthAI Tutor · {initialAnswer.topic}
            </h2>
          </div>

          <Button
            variant="outline"
            className="h-9 px-3 text-xs"
            onClick={() => {
              setLanguage("en");
              setSimplerMode((prev) => !prev);
            }}
          >
            {simplerMode
              ? "Show full explanation"
              : "Ask for a simpler explanation"}
          </Button>
        </div>

        <div className="flex flex-col gap-4">
          {initialAnswer.sections?.map((sec) => (
            <div key={sec.heading} className="flex flex-col gap-1">
              <h3 className="font-heading text-sm font-semibold text-ink">
                {sec.heading}
              </h3>
              <p className="text-sm leading-relaxed text-ink-muted">
                {sec.body}
              </p>
            </div>
          ))}
        </div>

        {initialAnswer.formula && (
          <div className="rounded-control border border-border-subtle bg-surface px-4 py-3 font-mono text-xs text-ink">
            {initialAnswer.formula}
          </div>
        )}

        <div className="grid gap-4 md:grid-cols-2">
          {initialAnswer.example && (
            <div className="rounded-control border border-border-subtle bg-surface p-4">
              <h3 className="mb-1 text-xs font-semibold text-primary">
                Practical Example
              </h3>
              <p className="text-xs leading-relaxed text-ink-muted">
                {initialAnswer.example}
              </p>
            </div>
          )}
          {initialAnswer.note && (
            <div className="rounded-control border border-highlight bg-highlight p-4">
              <h3 className="mb-1 text-xs font-semibold text-on-highlight">
                Important Note
              </h3>
              <p className="text-xs leading-relaxed text-on-highlight">
                {initialAnswer.note}
              </p>
            </div>
          )}
        </div>

        {/* Interactive Understanding Check */}
        <div className="flex flex-col gap-3 border-t border-border-subtle pt-5">
          <div className="flex items-center gap-2">
            <HelpCircle className="h-4 w-4 text-primary" aria-hidden="true" />
            <h3 className="font-heading text-sm font-semibold text-ink">
              Understanding Check
            </h3>
          </div>
          <p className="text-sm text-ink-muted">{TUTOR_CHECK_QUESTION.prompt}</p>
          <div className="grid gap-2.5 md:grid-cols-3">
            {TUTOR_CHECK_QUESTION.options.map((option) => {
              const isSelected = selectedChoice === option.label;
              const toneClass = !isSelected
                ? "border-border-subtle bg-surface text-ink hover:border-border-strong"
                : option.correct
                  ? "border-success bg-success-bg text-success"
                  : "border-error bg-error-bg text-error";

              return (
                <button
                  key={option.label}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => setSelectedChoice(option.label)}
                  className={`flex items-center gap-2 rounded-control border px-3.5 py-2.5 text-left text-xs font-medium transition-colors duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${toneClass}`}
                >
                  <span className="font-mono font-semibold">
                    {option.label})
                  </span>
                  <span>{option.text}</span>
                </button>
              );
            })}
          </div>
          {selectedOption && (
            <p
              role="status"
              className={`flex items-center gap-1.5 text-xs font-medium ${
                selectedOption.correct ? "text-success" : "text-error"
              }`}
            >
              {selectedOption.correct && (
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{selectedOption.reason}</span>
            </p>
          )}
        </div>
      </Card>

      {/* Follow-up turns */}
      {extraTurns.map((turn) => (
        <div key={turn.id} className="flex flex-col gap-3">
          <div className="ml-auto max-w-2xl rounded-card bg-sidebar px-5 py-3 text-sm text-on-sidebar">
            {turn.question}
          </div>
          <Card className="flex flex-col gap-3 p-5">
            <div className="flex items-center gap-2">
              <span
                className="flex h-7 w-7 items-center justify-center rounded-control bg-primary font-heading text-xs font-bold text-white"
                aria-hidden="true"
              >
                A
              </span>
              <h3 className="font-heading text-sm font-semibold text-ink">
                ArthAI Tutor · {turn.answer.topic}
              </h3>
            </div>
            {turn.answer.sections?.map((sec) => (
              <p key={sec.heading} className="text-sm text-ink-muted">
                <strong className="text-ink">{sec.heading}:</strong> {sec.body}
              </p>
            ))}
            {turn.answer.formula && (
              <div className="rounded-control border border-border-subtle bg-surface px-3.5 py-2 font-mono text-xs text-ink">
                {turn.answer.formula}
              </div>
            )}
            {turn.answer.note && (
              <p className="text-xs text-ink-muted">{turn.answer.note}</p>
            )}
          </Card>
        </div>
      ))}

      {/* Composer card */}
      <Card className="flex flex-col gap-3 p-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-ink-muted">Suggested:</span>
          {TUTOR_SUGGESTIONS.map((item) => (
            <button
              key={item.label}
              type="button"
              onClick={() => handleAsk(item.label, item.answer)}
              className="rounded-full border border-border-subtle bg-surface-muted px-3 py-1 text-xs font-medium text-ink transition-colors duration-150 cursor-pointer hover:border-primary hover:bg-highlight hover:text-on-highlight focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              {item.label}
            </button>
          ))}
        </div>

        <form onSubmit={handleSubmit} className="flex items-end gap-2.5">
          <textarea
            value={composer}
            onChange={(event) => setComposer(event.target.value)}
            placeholder="Ask a follow-up question about CPU Architecture, ALU, or Registers..."
            aria-label="Ask the AI Tutor"
            rows={2}
            className="min-h-[60px] flex-1 resize-y rounded-control border border-border-subtle bg-surface-muted px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-muted focus:bg-card focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-primary"
          />
          <Button type="submit" variant="primary" className="h-11 px-4">
            <span>Send</span>
            <Send className="h-4 w-4" aria-hidden="true" />
          </Button>
        </form>
      </Card>
    </div>
  );
}
