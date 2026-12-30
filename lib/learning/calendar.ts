export const INDIA_TZ = "Asia/Kolkata";

function toIstDateKey(value: Date | string): string {
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) {
    return toIstDateKey(new Date());
  }
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: INDIA_TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

export interface CalendarQuizEntry {
  quizId: string;
  documentId: string | null;
  topic: string;
  score: number;
  total: number;
  percent: number;
  timeIso: string;
  timeIstLabel: string;
  learned: boolean;
}

export interface CalendarTopicEntry {
  topic: string;
  source: "tutor" | "concept" | "diagram" | "quiz" | "log";
  documentId: string | null;
  sourceId: string | null;
  timeIso: string;
  timeIstLabel: string;
}

export interface CalendarRevisionEntry {
  topic: string;
  status: "weak" | "practicing" | "learned";
  documentId: string | null;
  nextRevisionDayIst: string;
  overdue: boolean;
}

export interface CalendarDayData {
  dateKey: string;
  learnedTopics: Array<{
    topic: string;
    documentId: string | null;
    quizId: string;
    percent: number;
  }>;
  studiedTopics: CalendarTopicEntry[];
  quizzes: CalendarQuizEntry[];
  revisionsDue: CalendarRevisionEntry[];
}

export const MONTH_KEY_REGEX = /^\d{4}-(0[1-9]|1[0-2])$/;

/** Returns YYYY-MM for a Date/ISO timestamp in Asia/Kolkata. */
export function toIstMonthKey(value: Date | string = new Date()): string {
  return toIstDateKey(value).slice(0, 7);
}

/** Moves a YYYY-MM month key by integer months. */
export function shiftMonthKey(monthKey: string, deltaMonths: number): string {
  const [y, m] = monthKey.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1 + deltaMonths, 1));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, "0");
  return `${yy}-${mm}`;
}

/**
 * Computes exact UTC ISO start (inclusive) and end (exclusive) timestamps
 * covering a calendar month in India Standard Time (UTC+05:30, no DST).
 */
export function getIstMonthUtcRange(monthKey: string): {
  startUtcIso: string;
  endUtcIso: string;
} {
  const startIst = new Date(`${monthKey}-01T00:00:00+05:30`);
  const nextMonth = shiftMonthKey(monthKey, 1);
  const endIst = new Date(`${nextMonth}-01T00:00:00+05:30`);
  return {
    startUtcIso: startIst.toISOString(),
    endUtcIso: endIst.toISOString(),
  };
}

/** Formats an ISO timestamp as `04:15 PM IST` in Asia/Kolkata. */
export function formatIstTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return `${new Intl.DateTimeFormat("en-IN", {
    timeZone: INDIA_TZ,
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  })
    .format(date)
    .toUpperCase()} IST`;
}

/** Formats a YYYY-MM key as e.g. `December 2026`. */
export function formatMonthHeading(monthKey: string): string {
  const [y, m] = monthKey.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, 15));
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "UTC",
    month: "long",
    year: "numeric",
  }).format(date);
}

/** Formats a YYYY-MM-DD key as e.g. `Wednesday, 30 Dec 2026`. */
export function formatFullDateLabel(dateKey: string): string {
  const [y, m, d] = dateKey.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "UTC",
    weekday: "long",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date);
}

export interface MonthCell {
  dateKey: string;
  dayNumber: number;
  inMonth: boolean;
}

/**
 * Builds a complete Sunday-to-Saturday grid covering every day of `monthKey`.
 */
export function buildMonthGrid(monthKey: string): MonthCell[] {
  const [y, m] = monthKey.split("-").map(Number);
  const firstDay = new Date(Date.UTC(y, m - 1, 1));
  const startWeekday = firstDay.getUTCDay(); // 0 = Sun
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();

  const totalCells = Math.ceil((startWeekday + daysInMonth) / 7) * 7;
  const cells: MonthCell[] = [];

  for (let i = 0; i < totalCells; i += 1) {
    const dt = new Date(Date.UTC(y, m - 1, 1 - startWeekday + i));
    const yy = dt.getUTCFullYear();
    const mm = String(dt.getUTCMonth() + 1).padStart(2, "0");
    const dd = String(dt.getUTCDate()).padStart(2, "0");
    const dateKey = `${yy}-${mm}-${dd}`;
    cells.push({
      dateKey,
      dayNumber: dt.getUTCDate(),
      inMonth: dt.getUTCMonth() === m - 1,
    });
  }

  return cells;
}

export function createEmptyDay(dateKey: string): CalendarDayData {
  return {
    dateKey,
    learnedTopics: [],
    studiedTopics: [],
    quizzes: [],
    revisionsDue: [],
  };
}
