import { z } from "zod";

export const SUPPORTED_LANGUAGES = ["en", "mr", "hi", "gu", "kn"] as const;
export type SupportedLanguage = (typeof SUPPORTED_LANGUAGES)[number];

export const EXPLANATION_LEVELS = ["simple", "standard", "technical"] as const;
export type ExplanationLevel = (typeof EXPLANATION_LEVELS)[number];

export const conceptExplainRequestSchema = z.object({
  documentId: z.string().uuid().nullable().optional(),
  concept: z
    .string()
    .trim()
    .min(2, "Concept must be at least 2 characters.")
    .max(2000, "Concept must be 2000 characters or fewer."),
  language: z.enum(SUPPORTED_LANGUAGES).default("en"),
  level: z.enum(EXPLANATION_LEVELS).default("simple"),
});

export type ConceptExplainRequest = z.infer<typeof conceptExplainRequestSchema>;

export const conceptTermSchema = z.object({
  term: z.string().min(1).max(120),
  meaning: z.string().min(1).max(400),
});

export const conceptExplainOutputSchema = z.object({
  original: z.string().nullable(),
  simpleEnglish: z.string().min(1),
  localized: z.string().min(1),
  terms: z.array(conceptTermSchema).min(1).max(8),
  analogy: z.string().min(1),
  takeaway: z.string().min(1),
  pageRefs: z.array(z.number().int().positive()),
});

export type ConceptExplainOutput = z.infer<typeof conceptExplainOutputSchema>;

export const LANGUAGE_LABELS: Record<
  SupportedLanguage,
  { name: string; native: string; beta: boolean }
> = {
  en: { name: "English", native: "English", beta: false },
  mr: { name: "Marathi", native: "मराठी (Marathi)", beta: false },
  hi: { name: "Hindi", native: "हिन्दी (Hindi)", beta: true },
  gu: { name: "Gujarati", native: "ગુજરાતી (Gujarati)", beta: true },
  kn: { name: "Kannada", native: "ಕನ್ನಡ (Kannada)", beta: true },
};

export const TUTOR_MODES = [
  "ask",
  "simpler",
  "example",
  "steps",
  "technical",
  "diagram",
  "practice",
] as const;
export type TutorMode = (typeof TUTOR_MODES)[number];

export const tutorChatRequestSchema = z.object({
  conversationId: z.string().uuid().nullable().optional(),
  documentId: z.string().uuid(),
  diagramId: z.string().uuid().nullable().optional(),
  selectedComponentId: z.string().trim().max(120).nullable().optional(),
  quizId: z.string().uuid().nullable().optional(),
  topic: z.string().trim().max(160).nullable().optional(),
  message: z
    .string()
    .trim()
    .min(1, "Please enter a question.")
    .max(1000, "Question must be 1000 characters or fewer."),
  language: z.enum(SUPPORTED_LANGUAGES).default("en"),
  level: z.enum(EXPLANATION_LEVELS).default("simple"),
  mode: z.enum(TUTOR_MODES).default("ask"),
});

export type TutorChatRequest = z.infer<typeof tutorChatRequestSchema>;

export const tutorPartSchema = z.object({
  explanation: z.string().min(1).max(3000),
  steps: z.array(z.string().min(1).max(600)).max(8),
  example: z.string().max(2000).nullable(),
  takeaway: z.string().max(1000).nullable(),
});

export type TutorAnswerPart = z.infer<typeof tutorPartSchema>;

export const tutorAnswerSchema = z.object({
  foundInDocument: z.boolean(),
  pageRefs: z.array(z.number().int().positive()),
  fromDocument: tutorPartSchema.nullable(),
  generalKnowledge: tutorPartSchema.nullable(),
  note: z.string().max(1000).nullable(),
  practiceQuestion: z.string().max(1000).nullable(),
});

export type TutorAnswerOutput = z.infer<typeof tutorAnswerSchema>;
