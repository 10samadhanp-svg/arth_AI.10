"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { MessageSquare, Sparkles } from "lucide-react";
import { Badge, Button, Card, Select, TextField } from "@/components/ui";
import {
  CONCEPT_BRIDGE_ITEMS,
  STUDIO_LANGUAGES,
  type ConceptBridgeItem,
  type DemoLanguage,
} from "@/lib/demo-data";

const TERM_POSITIONS = [
  { x: 430, y: 42 },
  { x: 430, y: 112 },
  { x: 430, y: 182 },
  { x: 430, y: 252 },
];

export function ConceptBridgeView() {
  const [conceptInput, setConceptInput] = useState(
    CONCEPT_BRIDGE_ITEMS[0].concept
  );
  const [language, setLanguage] = useState<DemoLanguage>("mr");
  const [activeItem, setActiveItem] = useState<ConceptBridgeItem>(
    CONCEPT_BRIDGE_ITEMS[0]
  );
  const [selectedTermIndex, setSelectedTermIndex] = useState(0);

  const loadConcept = (raw: string) => {
    const trimmed = raw.trim().toLowerCase();
    const match =
      CONCEPT_BRIDGE_ITEMS.find(
        (item) =>
          item.concept.toLowerCase().includes(trimmed) ||
          item.id.includes(trimmed)
      ) ?? CONCEPT_BRIDGE_ITEMS[0];
    setActiveItem(match);
    setConceptInput(match.concept);
    setSelectedTermIndex(0);
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    loadConcept(conceptInput);
  };

  const selectedTerm = activeItem.terms[selectedTermIndex] ?? activeItem.terms[0];

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-5">
      {/* Header card */}
      <Card className="flex flex-col gap-5 p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex flex-col gap-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="font-heading text-2xl font-semibold tracking-tight text-ink">
                Connect Ideas. Discover Relationships.
              </h1>
              <Badge variant="warning">Demo data</Badge>
            </div>
            <p className="text-sm text-ink-muted">
              Break down any Computer Engineering textbook concept into simple
              English, Marathi, key terms, and an analogy.
            </p>
          </div>

          <Link
            href="/tutor"
            className="inline-flex h-10 shrink-0 items-center gap-2 rounded-control border border-border-subtle bg-card px-3.5 text-sm font-medium text-ink transition-colors duration-150 hover:border-border-strong hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            <MessageSquare className="h-4 w-4 text-ink-muted" aria-hidden="true" />
            <span>Ask AI</span>
          </Link>
        </div>

        <form
          onSubmit={handleSubmit}
          className="grid gap-4 md:grid-cols-[minmax(0,1fr)_220px_auto] md:items-end"
        >
          <TextField
            label="Textbook concept"
            value={conceptInput}
            onChange={(event) => setConceptInput(event.target.value)}
            placeholder="e.g. Arithmetic Logic Unit (ALU)"
          />
          <Select
            label="Explain in"
            options={STUDIO_LANGUAGES}
            value={language}
            onChange={(event) =>
              setLanguage(event.target.value === "en" ? "en" : "mr")
            }
          />
          <Button type="submit" variant="primary" className="px-5">
            <Sparkles className="h-4 w-4" aria-hidden="true" />
            <span>Explain Concept</span>
          </Button>
        </form>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-ink-muted">Suggested concepts:</span>
          {CONCEPT_BRIDGE_ITEMS.map((item) => {
            const isActive = item.id === activeItem.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => loadConcept(item.concept)}
                className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                  isActive
                    ? "border-primary bg-highlight text-on-highlight"
                    : "border-border-subtle bg-surface-muted text-ink hover:border-border-strong"
                }`}
              >
                {item.concept}
              </button>
            );
          })}
        </div>
      </Card>

      {/* Main split: Term map + 6 explanation cards */}
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_390px] xl:items-start">
        {/* Centered navy relationship map */}
        <section
          aria-label="Concept term map"
          className="flex flex-col gap-4 rounded-card border border-navy-border bg-sidebar p-5 text-on-sidebar"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-heading text-sm font-semibold text-on-sidebar">
                Interactive Term Map
              </h2>
              <p className="text-xs text-sidebar-muted">
                Click any technical term kept in English to inspect its meaning.
              </p>
            </div>
            <Badge variant="navy">{activeItem.subject}</Badge>
          </div>

          <div className="flex min-h-[340px] items-center justify-center rounded-control border border-navy-border/60 bg-navy-surface/35 p-4">
            <svg
              viewBox="0 0 610 318"
              role="group"
              aria-label={`Term map for ${activeItem.concept}`}
              className="h-auto w-full max-w-[610px] select-none"
            >
              {/* Connection lines */}
              {activeItem.terms.map((termObj, index) => {
                const pos = TERM_POSITIONS[index];
                const isSelected = index === selectedTermIndex;
                return (
                  <path
                    key={termObj.term}
                    d={`M 230 159 C 310 159, 320 ${pos.y + 22}, ${pos.x - 10} ${pos.y + 22}`}
                    fill="none"
                    stroke={isSelected ? "#60A5FA" : "#3B547E"}
                    strokeWidth={isSelected ? 2.5 : 1.5}
                    strokeLinecap="round"
                  />
                );
              })}

              {/* Center/left concept node */}
              <rect
                x="24"
                y="112"
                width="206"
                height="94"
                rx="12"
                fill="#315FA8"
                stroke="#93C5FD"
                strokeWidth="2"
              />
              <text
                x="127"
                y="150"
                textAnchor="middle"
                fill="#FFFFFF"
                fontSize="14"
                fontWeight="600"
                fontFamily="var(--font-heading)"
              >
                {activeItem.concept.length > 22
                  ? activeItem.id === "alu"
                    ? "ALU"
                    : activeItem.concept
                  : activeItem.concept}
              </text>
              <text
                x="127"
                y="174"
                textAnchor="middle"
                fill="#EAF0FA"
                fontSize="11"
                fontFamily="var(--font-mono)"
              >
                {language === "mr" ? "Explain in: Marathi" : "Explain in: English"}
              </text>

              {/* Term nodes */}
              {activeItem.terms.map((termObj, index) => {
                const pos = TERM_POSITIONS[index];
                const isSelected = index === selectedTermIndex;
                return (
                  <g
                    key={termObj.term}
                    role="button"
                    tabIndex={0}
                    aria-pressed={isSelected}
                    aria-label={termObj.term}
                    onClick={() => setSelectedTermIndex(index)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        setSelectedTermIndex(index);
                      }
                    }}
                    className="cursor-pointer outline-none"
                  >
                    <rect
                      x={pos.x - 10}
                      y={pos.y}
                      width="174"
                      height="44"
                      rx="8"
                      fill={isSelected ? "#1F3B68" : "#192945"}
                      stroke={isSelected ? "#60A5FA" : "#2B3F63"}
                      strokeWidth={isSelected ? 2 : 1.5}
                    />
                    <text
                      x={pos.x + 77}
                      y={pos.y + 27}
                      textAnchor="middle"
                      fill={isSelected ? "#FFFFFF" : "#CBD5E1"}
                      fontSize="12.5"
                      fontWeight="600"
                      fontFamily="var(--font-mono)"
                    >
                      {termObj.term}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          {selectedTerm && (
            <div className="rounded-control border border-navy-border bg-navy-surface/80 px-4 py-3">
              <p className="font-mono text-xs font-semibold text-white">
                {selectedTerm.term}
              </p>
              <p className="mt-0.5 text-xs text-sidebar-muted">
                {selectedTerm.meaning}
              </p>
            </div>
          )}
        </section>

        {/* Right: exact 6 explanation cards */}
        <Card className="flex flex-col gap-3.5 p-5" aria-live="polite">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-1">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-primary">
                Six-Part Explanation
              </p>
              <h2 className="font-heading text-lg font-semibold text-ink">
                {activeItem.concept}
              </h2>
            </div>
            <Badge variant="primary">
              {language === "mr" ? "Marathi selected" : "English selected"}
            </Badge>
          </div>

          <div className="rounded-control border border-border-subtle bg-surface p-3.5">
            <h3 className="mb-1 text-xs font-semibold text-ink">Original</h3>
            <p className="text-xs leading-relaxed text-ink-muted">
              {activeItem.original}
            </p>
          </div>

          <div className="rounded-control border border-border-subtle bg-surface p-3.5">
            <h3 className="mb-1 text-xs font-semibold text-ink">
              Simple English
            </h3>
            <p className="text-xs leading-relaxed text-ink-muted">
              {activeItem.simpleEnglish}
            </p>
          </div>

          <div
            className={`rounded-control border p-3.5 ${
              language === "mr"
                ? "border-primary/40 bg-highlight/60"
                : "border-border-subtle bg-surface"
            }`}
          >
            <h3 className="mb-1 text-xs font-semibold text-ink">Marathi</h3>
            <p className="text-xs leading-relaxed text-ink">
              {activeItem.marathi}
            </p>
          </div>

          <div className="rounded-control border border-border-subtle bg-surface p-3.5">
            <h3 className="mb-2 text-xs font-semibold text-ink">
              Technical terms
            </h3>
            <ul className="space-y-1.5">
              {activeItem.terms.map((item, idx) => (
                <li
                  key={item.term}
                  className={`rounded-badge px-2 py-1 text-xs ${
                    idx === selectedTermIndex
                      ? "bg-highlight text-on-highlight"
                      : "text-ink-muted"
                  }`}
                >
                  <span className="font-mono font-semibold text-ink">
                    {item.term}:
                  </span>{" "}
                  {item.meaning}
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-control border border-border-subtle bg-surface p-3.5">
            <h3 className="mb-1 text-xs font-semibold text-ink">Analogy</h3>
            <p className="text-xs leading-relaxed text-ink-muted">
              {activeItem.analogy}
            </p>
          </div>

          <div className="rounded-control border border-highlight bg-highlight p-3.5">
            <h3 className="mb-1 text-xs font-semibold text-on-highlight">
              Key takeaway
            </h3>
            <p className="text-xs font-medium leading-relaxed text-on-highlight">
              {activeItem.takeaway}
            </p>
          </div>
        </Card>
      </div>
    </div>
  );
}
