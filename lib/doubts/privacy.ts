/**
 * Removes common personal details (emails, phone numbers, and simple name
 * introductions) from student text BEFORE storing as an anonymous doubt or
 * sending to AI clustering.
 */
export function redactPii(rawText: string): string {
  let text = rawText;

  // Emails
  text = text.replace(
    /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g,
    "[email removed]"
  );

  // Phone numbers (Indian 10-digit, +91, international formats with spaces/dashes)
  text = text.replace(
    /(?:\+?\d{1,3}[\s.-]?)?(?:\(?\d{3,5}\)?[\s.-]?)?\d{3,5}[\s.-]?\d{4,6}/g,
    (match) => {
      const digits = match.replace(/\D/g, "");
      return digits.length >= 10 && digits.length <= 13
        ? "[phone removed]"
        : match;
    }
  );

  // Simple name introductions ("my name is X", "I am X", "this is X")
  text = text.replace(
    /\b(my name is|i am|i'm|this is)\s+[A-Z][a-z]+(?:\s+[A-Z][a-z]+){0,2}\b/gi,
    "$1 [name removed]"
  );

  // Marathi/Hindi common name phrase ("माझे नाव X आहे" / "मेरा नाम X है")
  text = text.replace(/(माझे नाव|मेरा नाम)\s+[^\s,.;?!]+/g, "$1 [name removed]");

  return text.replace(/\s+/g, " ").trim();
}

export interface ClusterWithContributors {
  id: string;
  topic: string;
  label: string;
  suggestion: string;
  count: number;
  distinctStudentIds: ReadonlySet<string>;
}

export interface PublicClusterSummary {
  id: string;
  topic: string;
  label: string;
  suggestion: string;
  count: number;
}

/**
 * Privacy filter: returns ONLY clusters asked by at least `minDistinct`
 * (default 3) different students, stripping all student IDs.
 */
export function filterClustersForMinStudents(
  clusters: readonly ClusterWithContributors[],
  minDistinct = 3
): PublicClusterSummary[] {
  return clusters
    .filter((c) => c.distinctStudentIds.size >= minDistinct)
    .map((c) => ({
      id: c.id,
      topic: c.topic,
      label: c.label,
      suggestion: c.suggestion,
      count: c.count,
    }))
    .sort((a, b) => b.count - a.count);
}
