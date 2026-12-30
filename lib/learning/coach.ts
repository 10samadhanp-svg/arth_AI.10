export const COACH_ACTION_KINDS = [
  "open_diagram",
  "concept_bridge",
  "quiz",
  "audio",
  "revise",
] as const;

export type CoachActionKind = (typeof COACH_ACTION_KINDS)[number];

export interface CoachAction {
  kind: CoachActionKind;
  label: string;
  href?: string;
}

export interface CoachActionInput {
  documentId: string;
  topic: string | null;
  ownedDiagramId: string | null;
  savedMessageId: string | null;
  weakTopics: string[];
  dueRevisions: string[];
  foundInDocument: boolean;
}

/**
 * Picks at most ONE safe, verified next action from a fixed allow-list.
 * Never returns an unavailable action (e.g. open_diagram without an owned diagramId).
 * The UI only executes this action when the student explicitly clicks the button.
 */
export function pickNextCoachAction(
  input: CoachActionInput
): CoachAction | null {
  const focusTopic =
    input.dueRevisions[0] ||
    input.weakTopics[0] ||
    input.topic?.trim() ||
    "";

  if (input.dueRevisions.length > 0) {
    return {
      kind: "revise",
      label: `Revise due topic: ${input.dueRevisions[0]}`,
      href: "/dashboard",
    };
  }

  if (input.weakTopics.length > 0 && focusTopic) {
    return {
      kind: "concept_bridge",
      label: `Open Concept Bridge for ${focusTopic}`,
      href: `/concept-bridge?concept=${encodeURIComponent(focusTopic)}&documentId=${encodeURIComponent(input.documentId)}`,
    };
  }

  if (input.ownedDiagramId) {
    return {
      kind: "open_diagram",
      label: "Open Spatial Diagram Explorer",
      href: `/explorer/${encodeURIComponent(input.ownedDiagramId)}`,
    };
  }

  if (input.foundInDocument) {
    return {
      kind: "quiz",
      label: "Take a quick 5-question quiz",
    };
  }

  if (input.savedMessageId) {
    return {
      kind: "audio",
      label: "Listen to this explanation",
    };
  }

  return null;
}
