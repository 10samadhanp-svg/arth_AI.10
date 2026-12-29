export interface DoubtForClustering {
  id: string;
  topic: string;
  redactedQuestion: string;
}

export interface ClusterDraft {
  topic: string;
  label: string;
  suggestion: string;
  doubtIds: string[];
}

interface KeywordRule {
  topic: string;
  label: string;
  suggestion: string;
  keywords: string[];
}

const KEYWORD_RULES: KeywordRule[] = [
  {
    topic: "ALU",
    label: "Confusion around Arithmetic Logic Unit operations and flags",
    suggestion:
      "Walk through one addition and one comparison example showing how status flags (zero, carry, overflow) update.",
    keywords: ["alu", "arithmetic", "logic unit", "carry", "overflow", "flag", "flags", "adder"],
  },
  {
    topic: "Control Unit",
    label: "Questions about instruction decoding and control signals",
    suggestion:
      "Trace one fetch–decode–execute cycle on a simple block diagram highlighting which control signals turn on.",
    keywords: ["control unit", "decode", "control signal", "microprogram", "hardwired", "opcode", "cu"],
  },
  {
    topic: "Registers",
    label: "Role of CPU registers (PC, IR, MAR, MDR, accumulator)",
    suggestion:
      "Use a quick table comparing each register's single job during a memory read or instruction fetch.",
    keywords: ["register", "accumulator", "program counter", "mar", "mdr", "ir", "stack pointer"],
  },
  {
    topic: "Cache & Memory",
    label: "Cache hits/misses, mapping, and memory hierarchy",
    suggestion:
      "Show a worked example of direct vs associative mapping with clear hit/miss steps and locality analogies.",
    keywords: ["cache", "ram", "rom", "memory", "virtual memory", "paging", "hit", "miss", "hierarchy"],
  },
  {
    topic: "Pipelining",
    label: "Pipeline stages, stalls, and hazard handling",
    suggestion:
      "Draw a 5-stage pipeline timing diagram illustrating one data hazard and how forwarding resolves it.",
    keywords: ["pipeline", "pipelining", "hazard", "stall", "forwarding", "throughput", "stage"],
  },
  {
    topic: "System Bus & I/O",
    label: "Data, address, and control buses plus I/O interfacing",
    suggestion:
      "Contrast bus width vs address space with a concrete example, then summarize interrupt-driven I/O vs polling.",
    keywords: ["bus", "interrupt", "dma", "i/o", "input", "output", "address bus", "data bus", "polling"],
  },
  {
    topic: "OS & Deadlock",
    label: "Process scheduling, synchronization, and deadlock conditions",
    suggestion:
      "Review the four Coffman conditions with a resource-allocation graph and one scheduling Gantt chart.",
    keywords: ["deadlock", "semaphore", "mutex", "scheduling", "process", "thread", "cpu scheduling", "coffman"],
  },
  {
    topic: "AI Concepts",
    label: "Clarifying AI fundamentals, bias, and hallucination",
    suggestion:
      "Give one everyday example each of training-data bias and LLM hallucination, plus how verification reduces risk.",
    keywords: ["ai", "artificial intelligence", "bias", "hallucination", "llm", "chatgpt", "model", "machine learning"],
  },
];

/**
 * Deterministic keyword-based clustering fallback used when Gemini is
 * unavailable or returns invalid output. Never exposes exact student questions.
 */
export function clusterDoubtsByKeyword(
  doubts: readonly DoubtForClustering[]
): ClusterDraft[] {
  const buckets = new Map<string, ClusterDraft>();

  for (const doubt of doubts) {
    const haystack = `${doubt.topic} ${doubt.redactedQuestion}`.toLowerCase();
    let matched: KeywordRule | undefined;

    for (const rule of KEYWORD_RULES) {
      if (rule.keywords.some((kw) => haystack.includes(kw))) {
        matched = rule;
        break;
      }
    }

    const topic = matched?.topic ?? "General Concepts";
    const label =
      matched?.label ?? "General questions needing step-by-step revision";
    const suggestion =
      matched?.suggestion ??
      "Revisit the core definitions with a worked textbook example and a short recap quiz.";

    const existing = buckets.get(topic);
    if (existing) {
      existing.doubtIds.push(doubt.id);
    } else {
      buckets.set(topic, {
        topic,
        label,
        suggestion,
        doubtIds: [doubt.id],
      });
    }
  }

  return Array.from(buckets.values());
}
