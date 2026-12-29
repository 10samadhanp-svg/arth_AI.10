/**
 * Pure learning-loop helpers for weak-topic detection, mastery status,
 * Asia/Kolkata day bucketing, and 1/3/7-day spaced revision scheduling.
 */

export const INDIA_TZ = "Asia/Kolkata";
export const REVISION_INTERVAL_DAYS = [1, 3, 7] as const;

export interface TopicAttemptSnapshot {
  topic: string;
  timeIso: string;
  score: number;
  total: number;
  wrongConcepts: string[];
}

export interface TopicStatus {
  topic: string;
  status: "weak" | "practicing" | "learned";
  attempts: number;
  wrongCount: number;
  lastAttemptIso: string;
  lastDayIst: string;
  nextRevisionDayIst: string;
  revisionDue: boolean;
  intervalDays: 1 | 3 | 7;
}

/**
 * Formats an ISO timestamp or Date as YYYY-MM-DD in India Standard Time (Asia/Kolkata).
 */
export function toIstDateKey(value: Date | string): string {
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) {
    return toIstDateKey(new Date());
  }
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: INDIA_TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  return formatter.format(date);
}

/**
 * Adds integer calendar days to a YYYY-MM-DD date key.
 */
export function addDaysToDateKey(dateKey: string, days: number): string {
  const [y, m, d] = dateKey.split("-").map((n) => Number(n));
  const utc = new Date(Date.UTC(y, m - 1, d + days));
  return utc.toISOString().slice(0, 10);
}

/**
 * Computes day difference (b - a) between two YYYY-MM-DD date keys.
 */
export function diffDateKeys(a: string, b: string): number {
  const [ay, am, ad] = a.split("-").map(Number);
  const [by, bm, bd] = b.split("-").map(Number);
  const msA = Date.UTC(ay, am - 1, ad);
  const msB = Date.UTC(by, bm - 1, bd);
  return Math.round((msB - msA) / 86_400_000);
}

export function normalizeTopicName(raw: string): string {
  return raw.trim().replace(/\s+/g, " ");
}

/**
 * Simple weak-topic rule:
 * - A topic is "weak" if it was missed in the student's most recent attempt OR
 *   it has wrongCount >= 2 and latest score < 60%.
 * - A topic is "learned" ONLY when the student passes a quiz (>= 60%) with zero
 *   wrong answers on that topic in the most recent attempt. (Chat alone never marks learned.)
 * - Revision cadence: 1 day if weak, 3 days after 1 clean pass, 7 days after 2+ clean passes.
 */
export function summarizeTopicStatuses(
  attempts: TopicAttemptSnapshot[],
  now: Date | string = new Date()
): TopicStatus[] {
  const todayIst = toIstDateKey(now);
  const byTopic = new Map<
    string,
    {
      displayName: string;
      events: Array<{
        timeIso: string;
        dayIst: string;
        passed: boolean;
        missed: boolean;
      }>;
    }
  >();

  const sorted = [...attempts].sort(
    (a, b) => new Date(a.timeIso).getTime() - new Date(b.timeIso).getTime()
  );

  for (const attempt of sorted) {
    const dayIst = toIstDateKey(attempt.timeIso);
    const ratio = attempt.total > 0 ? attempt.score / attempt.total : 0;
    const passed = ratio >= 0.6;
    const wrongSet = new Set(
      attempt.wrongConcepts.map((c) => normalizeTopicName(c).toLowerCase()).filter(Boolean)
    );

    const touchedTopics = new Set<string>();
    const mainTopic = normalizeTopicName(attempt.topic);
    if (mainTopic) touchedTopics.add(mainTopic);
    for (const c of attempt.wrongConcepts) {
      const clean = normalizeTopicName(c);
      if (clean) touchedTopics.add(clean);
    }

    for (const name of touchedTopics) {
      const key = name.toLowerCase();
      const bucket = byTopic.get(key) ?? { displayName: name, events: [] };
      bucket.events.push({
        timeIso: attempt.timeIso,
        dayIst,
        passed,
        missed: wrongSet.has(key),
      });
      byTopic.set(key, bucket);
    }
  }

  const statuses: TopicStatus[] = [];
  for (const bucket of byTopic.values()) {
    const latest = bucket.events[bucket.events.length - 1];
    if (!latest) continue;
    const wrongCount = bucket.events.filter((e) => e.missed).length;
    const cleanPasses = bucket.events.filter((e) => e.passed && !e.missed).length;

    let status: TopicStatus["status"];
    if (latest.missed || (!latest.passed && wrongCount > 0)) {
      status = "weak";
    } else if (latest.passed && !latest.missed) {
      status = "learned";
    } else {
      status = "practicing";
    }

    const intervalDays: 1 | 3 | 7 =
      status === "weak" ? 1 : cleanPasses >= 2 ? 7 : 3;
    const nextRevisionDayIst = addDaysToDateKey(latest.dayIst, intervalDays);
    const revisionDue = diffDateKeys(nextRevisionDayIst, todayIst) >= 0;

    statuses.push({
      topic: bucket.displayName,
      status,
      attempts: bucket.events.length,
      wrongCount,
      lastAttemptIso: latest.timeIso,
      lastDayIst: latest.dayIst,
      nextRevisionDayIst,
      revisionDue,
      intervalDays,
    });
  }

  statuses.sort((a, b) => {
    const rank = (s: TopicStatus["status"]) =>
      s === "weak" ? 0 : s === "practicing" ? 1 : 2;
    const diff = rank(a.status) - rank(b.status);
    if (diff !== 0) return diff;
    if (a.revisionDue !== b.revisionDue) return a.revisionDue ? -1 : 1;
    return b.lastAttemptIso.localeCompare(a.lastAttemptIso);
  });

  return statuses;
}
