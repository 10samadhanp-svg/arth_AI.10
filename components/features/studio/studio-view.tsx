"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Badge, Card, Select, TextField } from "@/components/ui";
import { CpuDiagram } from "@/components/features/cpu/cpu-diagram";
import {
  STUDIO_EXPLANATIONS,
  STUDIO_LANGUAGES,
  STUDIO_LEVELS,
  STUDIO_SUBJECTS,
  type DemoLanguage,
} from "@/lib/demo-data";

export function StudioView() {
  const [subject, setSubject] = useState(STUDIO_SUBJECTS[0].value);
  const [topic, setTopic] = useState("Basic CPU Architecture");
  const [level, setLevel] = useState(STUDIO_LEVELS[1].value);
  const [language, setLanguage] = useState<DemoLanguage>("en");

  const cards = STUDIO_EXPLANATIONS[language];

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      {/* Header & filter controls */}
      <Card className="flex flex-col gap-5 p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex flex-col gap-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="font-heading text-2xl font-semibold tracking-tight text-ink">
                Visual Studio
              </h1>
              <Badge variant="warning">Demo data</Badge>
            </div>
            <p className="text-sm text-ink-muted">
              Structured, diagram-first Computer Engineering lesson preview.
              Switch language to read explanations in English or Marathi.
            </p>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Select
            label="Subject"
            options={STUDIO_SUBJECTS}
            value={subject}
            onChange={(event) => setSubject(event.target.value)}
          />
          <TextField
            label="Topic"
            value={topic}
            onChange={(event) => setTopic(event.target.value)}
            placeholder="Basic CPU Architecture"
          />
          <Select
            label="Level"
            options={STUDIO_LEVELS}
            value={level}
            onChange={(event) => setLevel(event.target.value)}
          />
          <Select
            label="Language"
            options={STUDIO_LANGUAGES}
            value={language}
            onChange={(event) =>
              setLanguage(event.target.value === "mr" ? "mr" : "en")
            }
          />
        </div>
      </Card>

      {/* Main lesson card */}
      <Card className="flex flex-col gap-6 p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex flex-col gap-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="primary">Demo Visual Lesson</Badge>
              <Badge variant="neutral">{subject}</Badge>
            </div>
            <h2 className="font-heading text-2xl font-semibold tracking-tight text-ink">
              {topic.trim() || "Basic CPU Architecture"}
            </h2>
            <p className="text-sm text-ink-muted">
              Core CPU organization showing ALU, Control Unit, Registers,
              Memory, and I/O connected by internal buses.
            </p>
          </div>

          <Link
            href="/explorer"
            className="inline-flex h-10 shrink-0 items-center gap-2 rounded-control bg-primary px-4 text-sm font-medium text-white transition-colors duration-150 hover:bg-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            <span>Open Diagram Explorer</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>

        {/* Centered navy diagram */}
        <div className="flex items-center justify-center rounded-card border border-navy-border bg-sidebar p-5 sm:p-8">
          <CpuDiagram />
        </div>

        {/* 2x2 Explanation cards */}
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-heading text-lg font-semibold text-ink">
              AI Explanation
            </h3>
            <span className="text-xs text-ink-muted">
              {language === "mr" ? "मराठी (Marathi) · Demo data" : "English · Demo data"}
            </span>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            {cards.map((card) => (
              <div
                key={card.heading}
                className="flex flex-col gap-2 rounded-control border border-border-subtle bg-surface p-4"
              >
                <h4 className="font-heading text-sm font-semibold text-ink">
                  {card.heading}
                </h4>
                <p className="text-sm leading-relaxed text-ink-muted">
                  {card.body}
                </p>
              </div>
            ))}
          </div>
        </div>
      </Card>
    </div>
  );
}
