export interface StoredQuizQuestion {
  id: number;
  text: string;
  options: [string, string, string, string];
  correctChoice: number;
  why: string;
  concept?: string;
  pageRef?: number | null;
}

export interface PublicQuizQuestion {
  id: number;
  text: string;
  options: [string, string, string, string];
}

export interface PublicQuizGenerateResponse {
  quizId: string;
  questions: PublicQuizQuestion[];
}

export interface QuizAnswerInput {
  id: number;
  choice: number;
}

export interface QuizQuestionResult {
  id: number;
  correct: boolean;
  correctChoice: number;
  why: string;
  concept?: string;
  pageRef?: number | null;
}

export interface QuizWrongAnswerRecord {
  concept: string;
  question: string;
  chosenOption: string;
  correctOption: string;
  pageRef: number | null;
}

export interface QuizAttemptResultEntry {
  time: string;
  score: number;
  total: number;
  wrongAnswers: QuizWrongAnswerRecord[];
}

export interface QuizScoreResponse {
  score: number;
  total: number;
  results: QuizQuestionResult[];
  weakConcepts: string[];
  allCorrect: boolean;
}

/**
 * Returns true if all 4 options are non-empty and distinct (case-insensitive).
 */
export function hasDistinctOptions(options: readonly string[]): boolean {
  if (options.length !== 4) return false;
  const seen = new Set<string>();
  for (const raw of options) {
    const norm = raw.trim().toLowerCase().replace(/\s+/g, " ");
    if (!norm || seen.has(norm)) return false;
    seen.add(norm);
  }
  return true;
}

/**
 * Fisher-Yates shuffle for each question's 4 options, updating `correctChoice`
 * so it still points at the exact same correct answer text.
 */
export function shuffleQuizQuestions(
  questions: readonly StoredQuizQuestion[],
  randomFn: () => number = Math.random
): StoredQuizQuestion[] {
  return questions.map((q, index) => {
    const tagged = q.options.map((text, optIdx) => ({
      text,
      isCorrect: optIdx === q.correctChoice,
    }));

    for (let i = tagged.length - 1; i > 0; i -= 1) {
      const j = Math.floor(randomFn() * (i + 1));
      const tmp = tagged[i];
      tagged[i] = tagged[j];
      tagged[j] = tmp;
    }

    const newCorrectChoice = tagged.findIndex((item) => item.isCorrect);
    return {
      id: index + 1,
      text: q.text.trim(),
      options: [
        tagged[0].text.trim(),
        tagged[1].text.trim(),
        tagged[2].text.trim(),
        tagged[3].text.trim(),
      ],
      correctChoice: newCorrectChoice >= 0 ? newCorrectChoice : 0,
      why: q.why.trim(),
      ...(q.concept?.trim() ? { concept: q.concept.trim().slice(0, 80) } : {}),
      ...(q.pageRef !== undefined ? { pageRef: q.pageRef } : {}),
    };
  });
}

/**
 * Strips answer keys (`correctChoice`, `why`, `concept`, `pageRef`)
 * so they NEVER reach the browser early.
 */
export function toPublicQuizQuestions(
  questions: readonly StoredQuizQuestion[]
): PublicQuizQuestion[] {
  return questions.map((q) => ({
    id: q.id,
    text: q.text,
    options: [q.options[0], q.options[1], q.options[2], q.options[3]],
  }));
}

export function toPublicQuizGenerateResponse(
  quizId: string,
  questions: readonly StoredQuizQuestion[]
): PublicQuizGenerateResponse {
  return {
    quizId,
    questions: toPublicQuizQuestions(questions),
  };
}

function uniqueConcepts(items: readonly string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of items) {
    const trimmed = raw.trim();
    const key = trimmed.toLowerCase();
    if (!trimmed || seen.has(key)) continue;
    seen.add(key);
    out.push(trimmed);
  }
  return out;
}

/**
 * Scores a student's answers against the stored answer key on the server.
 */
export function scoreQuiz(
  storedQuestions: readonly StoredQuizQuestion[],
  answers: readonly QuizAnswerInput[]
): QuizScoreResponse {
  const answerById = new Map<number, number>();
  for (const ans of answers) {
    answerById.set(ans.id, ans.choice);
  }

  let score = 0;
  const wrongConceptList: string[] = [];

  const results: QuizQuestionResult[] = storedQuestions.map((q) => {
    const picked = answerById.get(q.id);
    const correct = picked === q.correctChoice;
    if (correct) {
      score += 1;
    } else if (q.concept?.trim()) {
      wrongConceptList.push(q.concept.trim());
    }
    return {
      id: q.id,
      correct,
      correctChoice: q.correctChoice,
      why: q.why,
      ...(q.concept ? { concept: q.concept } : {}),
      ...(q.pageRef !== undefined ? { pageRef: q.pageRef } : {}),
    };
  });

  return {
    score,
    total: storedQuestions.length,
    results,
    weakConcepts: uniqueConcepts(wrongConceptList),
    allCorrect: score === storedQuestions.length && storedQuestions.length > 0,
  };
}

/**
 * Builds an attempt log entry suitable for appending to `quizzes.results`.
 */
export function buildQuizAttemptResult(
  storedQuestions: readonly StoredQuizQuestion[],
  answers: readonly QuizAnswerInput[],
  score: number,
  nowIso: string = new Date().toISOString()
): QuizAttemptResultEntry {
  const answerById = new Map<number, number>();
  for (const ans of answers) {
    answerById.set(ans.id, ans.choice);
  }

  const wrongAnswers: QuizWrongAnswerRecord[] = [];
  for (const q of storedQuestions) {
    const picked = answerById.get(q.id);
    if (picked === q.correctChoice) continue;
    wrongAnswers.push({
      concept: q.concept?.trim() || q.text.slice(0, 60),
      question: q.text,
      chosenOption:
        typeof picked === "number" && q.options[picked]
          ? q.options[picked]
          : "",
      correctOption: q.options[q.correctChoice] ?? "",
      pageRef: typeof q.pageRef === "number" && q.pageRef > 0 ? q.pageRef : null,
    });
  }

  return {
    time: nowIso,
    score,
    total: storedQuestions.length,
    wrongAnswers,
  };
}

/**
 * Safely reads the latest attempt's wrong answers from a stored `quizzes.results` JSON column.
 */
export function getLatestWrongAnswers(
  rawResults: unknown
): QuizWrongAnswerRecord[] {
  if (!Array.isArray(rawResults) || rawResults.length === 0) return [];
  const last = rawResults[rawResults.length - 1];
  if (!last || typeof last !== "object") return [];
  const maybeWrong = (last as { wrongAnswers?: unknown }).wrongAnswers;
  if (!Array.isArray(maybeWrong)) return [];

  const out: QuizWrongAnswerRecord[] = [];
  for (const item of maybeWrong) {
    if (!item || typeof item !== "object") continue;
    const obj = item as Record<string, unknown>;
    const concept = typeof obj.concept === "string" ? obj.concept.trim() : "";
    const question = typeof obj.question === "string" ? obj.question.trim() : "";
    const chosenOption =
      typeof obj.chosenOption === "string" ? obj.chosenOption.trim() : "";
    const correctOption =
      typeof obj.correctOption === "string" ? obj.correctOption.trim() : "";
    const pageRef =
      typeof obj.pageRef === "number" && Number.isInteger(obj.pageRef) && obj.pageRef > 0
        ? obj.pageRef
        : null;
    if (concept || question) {
      out.push({ concept: concept || question.slice(0, 60), question, chosenOption, correctOption, pageRef });
    }
  }
  return out;
}
