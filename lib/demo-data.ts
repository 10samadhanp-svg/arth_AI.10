import type { SidebarUser } from "@/components/layout";

export type CpuComponentId = "alu" | "cu" | "registers" | "memory" | "io";
export type DemoLanguage = "en" | "mr";

export interface CpuComponentInfo {
  id: CpuComponentId;
  name: string;
  shortName: string;
  group: string;
  summary: string;
  functions: string[];
  inputs: string[];
  outputs: string[];
  relatedIds: CpuComponentId[];
  workingExplanation: string;
  analogy: string;
  diagramLabel: string;
  diagramSubLabel: string;
}

export interface CpuConnection {
  id: string;
  from: CpuComponentId;
  to: CpuComponentId;
  label: string;
}

export interface ContinueLearningItem {
  id: string;
  subject: string;
  title: string;
  meta: string;
  progress: number;
  href: string;
}

export interface StudioCardContent {
  heading: string;
  body: string;
}

export const DEMO_USER: SidebarUser = {
  name: "Aarav Kulkarni",
  subtitle: "B.Tech CE · Sem 4",
  initials: "AK",
};

export const CPU_COMPONENTS: CpuComponentInfo[] = [
  {
    id: "alu",
    name: "Arithmetic Logic Unit (ALU)",
    shortName: "ALU",
    group: "Execution Unit",
    summary:
      "The computational core of the CPU responsible for all arithmetic, logical, and bit-shift operations.",
    functions: [
      "Performs addition, subtraction, multiplication, and division",
      "Executes bitwise AND, OR, XOR, NOT, and shift operations",
      "Updates status flags (Carry, Zero, Sign, Overflow)",
    ],
    inputs: ["Registers (operands)", "Control signals"],
    outputs: ["Computed result", "Status flags"],
    relatedIds: ["cu", "registers"],
    workingExplanation:
      "When the Control Unit decodes an instruction such as ADD R1, R2, operands travel from the Registers into the ALU. The ALU computes the sum and writes the result back to a destination register while updating status flags.",
    analogy:
      "Think of the ALU as a precision calculator on a workbench: Registers hand it the numbers, and the ALU returns the exact answer.",
    diagramLabel: "ALU",
    diagramSubLabel: "Arithmetic & Logic",
  },
  {
    id: "cu",
    name: "Control Unit (CU)",
    shortName: "Control Unit",
    group: "Control Path",
    summary:
      "Directs and coordinates every part of the CPU by fetching, decoding, and timing instructions.",
    functions: [
      "Fetches the next instruction from Memory",
      "Decodes opcodes to determine which operation is required",
      "Sends timing and control signals to ALU, Registers, Memory, and I/O",
    ],
    inputs: ["Instruction from Memory", "Status flags from ALU"],
    outputs: ["ALU control signals", "Read / write signals"],
    relatedIds: ["alu", "registers", "memory", "io"],
    workingExplanation:
      "The Control Unit acts like a traffic conductor. It reads each instruction, translates it into a sequence of electrical signals, and tells the ALU, Registers, Memory, and I/O devices exactly when to act.",
    analogy:
      "Like a conductor leading an orchestra, the Control Unit does not play an instrument itself — it tells every section when to start and stop.",
    diagramLabel: "Control Unit",
    diagramSubLabel: "Decode & Timing",
  },
  {
    id: "registers",
    name: "Registers",
    shortName: "Registers",
    group: "Internal Storage",
    summary:
      "Ultra-fast storage locations inside the CPU that temporarily hold active data, addresses, and instructions.",
    functions: [
      "Stores immediate operands for the ALU",
      "Holds the Program Counter (PC) and Instruction Register (IR)",
      "Buffers data moving between Memory and the execution units",
    ],
    inputs: ["Data from Memory", "Results from ALU", "Control signals"],
    outputs: ["Operands to ALU", "Data to Memory"],
    relatedIds: ["alu", "cu", "memory"],
    workingExplanation:
      "Accessing main Memory takes many clock cycles, so the CPU keeps the values it needs right now inside Registers. During execution, Registers feed values straight into the ALU and capture its outputs.",
    analogy:
      "If Memory is a bookshelf across the room, Registers are the small tray right beside your hand holding the pages you are currently reading.",
    diagramLabel: "Registers",
    diagramSubLabel: "PC · IR · AX · BX",
  },
  {
    id: "memory",
    name: "Memory (RAM)",
    shortName: "Memory",
    group: "Main Storage",
    summary:
      "Stores program instructions and data currently in use so the CPU can read and write them by address.",
    functions: [
      "Holds active program instructions ready for fetching",
      "Stores variables, arrays, and stack frames during execution",
      "Responds to read and write commands on the system bus",
    ],
    inputs: ["Address & control signals", "Write data from CPU / I/O"],
    outputs: ["Instructions to Control Unit", "Data to Registers"],
    relatedIds: ["cu", "registers", "io"],
    workingExplanation:
      "Every byte in Memory has a unique address. When the CPU needs an instruction or value, it places the address on the bus, the Control Unit triggers a read, and Memory returns the contents into Registers.",
    analogy:
      "Like numbered lockers in a lab, Memory keeps every instruction and variable in a known slot so the CPU can retrieve it quickly.",
    diagramLabel: "Memory",
    diagramSubLabel: "Instructions & Data",
  },
  {
    id: "io",
    name: "Input / Output (I/O)",
    shortName: "I/O",
    group: "Peripherals",
    summary:
      "Connects the CPU and Memory to external devices such as keyboards, displays, storage drives, and sensors.",
    functions: [
      "Receives raw input from external devices for processing",
      "Sends processed results out to screens, printers, or storage",
      "Coordinates data transfers via control signals and interrupts",
    ],
    inputs: ["External user / device data", "Control signals from CU"],
    outputs: ["Processed output", "Input data to Memory / CPU"],
    relatedIds: ["cu", "memory"],
    workingExplanation:
      "Because external devices run slower than the CPU, I/O controllers manage handshaking and buffering. Under the Control Unit's supervision, data moves cleanly between peripherals, Memory, and the CPU.",
    analogy:
      "Like the reception desk of an office building, I/O handles everything entering from outside and everything sent back out.",
    diagramLabel: "I / O",
    diagramSubLabel: "Keyboard · Display",
  },
];

export const CPU_COMPONENTS_BY_ID: Record<CpuComponentId, CpuComponentInfo> = {
  alu: CPU_COMPONENTS[0],
  cu: CPU_COMPONENTS[1],
  registers: CPU_COMPONENTS[2],
  memory: CPU_COMPONENTS[3],
  io: CPU_COMPONENTS[4],
};

export const CPU_CONNECTIONS: CpuConnection[] = [
  { id: "c-io-cu", from: "io", to: "cu", label: "Control / I/O" },
  { id: "c-cu-reg", from: "cu", to: "registers", label: "Timing" },
  { id: "c-cu-alu", from: "cu", to: "alu", label: "Control signals" },
  { id: "c-reg-alu", from: "registers", to: "alu", label: "Operands" },
  { id: "c-reg-mem", from: "registers", to: "memory", label: "Data / Addr" },
  { id: "c-cu-mem", from: "cu", to: "memory", label: "Read / Write" },
];

export const DASHBOARD_CPU_CALLOUTS = [
  {
    step: 1,
    title: "ALU",
    text: "Runs arithmetic, logic, and bit-shift operations using values from Registers.",
  },
  {
    step: 2,
    title: "Control Unit",
    text: "Decodes instructions and sends timing signals across the CPU, Memory, and I/O.",
  },
  {
    step: 3,
    title: "Registers",
    text: "Hold immediate operands, addresses, and results right beside the ALU.",
  },
  {
    step: 4,
    title: "Memory & I/O",
    text: "Store active programs and exchange data with external devices.",
  },
];

export const CONTINUE_LEARNING: ContinueLearningItem[] = [
  {
    id: "cpu-datapath",
    subject: "Computer Organization",
    title: "CPU Architecture & Data Path",
    meta: "Demo lesson · 5 interactive blocks",
    progress: 75,
    href: "/explorer",
  },
  {
    id: "alu-ops",
    subject: "Digital Logic & COA",
    title: "ALU Operations & Flags",
    meta: "Demo lesson · Control signals overview",
    progress: 45,
    href: "/studio",
  },
  {
    id: "mem-io",
    subject: "Computer Organization",
    title: "Memory Hierarchy & I/O",
    meta: "Demo lesson · Bus communication",
    progress: 90,
    href: "/studio",
  },
];

export const STUDIO_SUBJECTS = [
  {
    value: "Computer Organization and Architecture",
    label: "Computer Organization & Architecture",
  },
  { value: "Operating Systems", label: "Operating Systems" },
  { value: "Data Structures", label: "Data Structures" },
];

export const STUDIO_LEVELS = [
  { value: "simple", label: "Simple" },
  { value: "standard", label: "Undergraduate (Standard)" },
  { value: "technical", label: "Technical" },
];

export const STUDIO_LANGUAGES = [
  { value: "en", label: "English" },
  { value: "mr", label: "मराठी (Marathi)" },
];

export const STUDIO_EXPLANATIONS: Record<DemoLanguage, StudioCardContent[]> = {
  en: [
    {
      heading: "What is the CPU?",
      body: "The Central Processing Unit (CPU) executes program instructions. Inside it, the Control Unit, Registers, and ALU work together on every clock cycle.",
    },
    {
      heading: "How the Control Unit and ALU work",
      body: "The Control Unit decodes each instruction and sends control signals to the ALU. The ALU performs the exact arithmetic or logical step and updates status flags.",
    },
    {
      heading: "How data moves",
      body: "Instructions and data are fetched from Memory into Registers, processed inside the ALU, and written back to Registers or Memory over internal buses.",
    },
    {
      heading: "Role of Memory and I/O",
      body: "Memory holds active programs and variables by address, while I/O connects the system to keyboards, displays, and storage under Control Unit coordination.",
    },
  ],
  mr: [
    {
      heading: "CPU म्हणजे काय?",
      body: "Central Processing Unit (CPU) program मधील instructions execute करतो. त्याच्या आत Control Unit, Registers आणि ALU प्रत्येक clock cycle मध्ये एकत्र काम करतात.",
    },
    {
      heading: "Control Unit आणि ALU कसे काम करतात?",
      body: "Control Unit प्रत्येक instruction decode करतो आणि ALU ला control signals पाठवतो. ALU arithmetic किंवा logical operation पूर्ण करून status flags update करतो.",
    },
    {
      heading: "Data कसा प्रवास करतो?",
      body: "Instructions आणि data Memory मधून Registers मध्ये आणले जातात, ALU मध्ये process होतात आणि पुन्हा Registers किंवा Memory मध्ये bus द्वारे पाठवले जातात.",
    },
    {
      heading: "Memory आणि I/O ची भूमिका",
      body: "Memory मध्ये active programs आणि variables address नुसार साठवले जातात, तर I/O Control Unit च्या देखरेखीखाली keyboard, display आणि storage शी जोडले जाते.",
    },
  ],
};

export interface ConceptTerm {
  term: string;
  meaning: string;
}

export interface ConceptBridgeItem {
  id: string;
  concept: string;
  subject: string;
  original: string;
  simpleEnglish: string;
  marathi: string;
  terms: ConceptTerm[];
  analogy: string;
  takeaway: string;
}

export const CONCEPT_BRIDGE_ITEMS: ConceptBridgeItem[] = [
  {
    id: "alu",
    concept: "Arithmetic Logic Unit (ALU)",
    subject: "Computer Organization",
    original:
      "The Arithmetic Logic Unit (ALU) is a combinational digital circuit inside the CPU that performs arithmetic and bitwise logical operations on binary operands guided by control signals.",
    simpleEnglish:
      "The ALU is the math and decision-making part of the CPU. It takes numbers from Registers, runs operations like add or compare, and sends back the answer along with status flags.",
    marathi:
      "ALU हा CPU मधला गणित आणि logical निर्णय घेणारा भाग आहे. तो Registers मधून operands घेतो, addition किंवा comparison सारखी operations करतो आणि उत्तर व status flags परत देतो.",
    terms: [
      {
        term: "operands",
        meaning: "The input values the ALU works on (for example, R1 and R2).",
      },
      {
        term: "opcode",
        meaning: "The part of an instruction that tells which operation to run.",
      },
      {
        term: "status flags",
        meaning: "Single-bit markers like Zero, Carry, and Overflow set after an operation.",
      },
      {
        term: "control signals",
        meaning: "Electrical commands from the Control Unit selecting the ALU mode.",
      },
    ],
    analogy:
      "Like a lab calculator that waits for two numbers and a button press (add, subtract, compare), then displays the result and any overflow alert.",
    takeaway:
      "The ALU does the actual calculation inside the CPU; the Control Unit only tells it what to compute.",
  },
  {
    id: "control-unit",
    concept: "Control Unit",
    subject: "Computer Organization",
    original:
      "The Control Unit directs operation of the processor by generating timed control signals that govern instruction fetching, decoding, memory access, and execution pathways.",
    simpleEnglish:
      "The Control Unit is the coordinator of the CPU. It reads each instruction, figures out what needs to happen, and sends signals so every other block acts in the right order.",
    marathi:
      "Control Unit हा CPU चा समन्वयक आहे. तो प्रत्येक instruction वाचतो, ती decode करतो आणि इतर सर्व भागांनी योग्य क्रमाने काम करावे म्हणून control signals पाठवतो.",
    terms: [
      {
        term: "fetch cycle",
        meaning: "Reading the next instruction from Memory using the Program Counter.",
      },
      {
        term: "decode",
        meaning: "Translating a binary instruction into specific control actions.",
      },
      {
        term: "clock cycle",
        meaning: "One beat of the processor clock that keeps every block synchronized.",
      },
      {
        term: "bus",
        meaning: "Shared wiring carrying data, addresses, and control signals.",
      },
    ],
    analogy:
      "Like a traffic signal controller at a busy junction, the Control Unit decides which unit sends data and which unit waits.",
    takeaway:
      "Without the Control Unit, the ALU, Registers, and Memory could not stay synchronized.",
  },
  {
    id: "operating-system",
    concept: "Operating System",
    subject: "Operating Systems",
    original:
      "An operating system is system software that manages computer hardware and software resources and provides common services for executing application programs.",
    simpleEnglish:
      "An Operating System sits between your programs and the hardware. It shares CPU time, Memory, and I/O devices fairly so multiple apps can run safely together.",
    marathi:
      "Operating System हा programs आणि hardware यांच्या मधला स्तर आहे. तो CPU time, Memory आणि I/O devices सुरक्षितपणे व योग्य प्रकारे सर्व apps मध्ये वाटून देतो.",
    terms: [
      {
        term: "hardware",
        meaning: "Physical parts of the computer such as CPU, Memory, and keyboard.",
      },
      {
        term: "process",
        meaning: "A program that is currently loaded and running in Memory.",
      },
      {
        term: "scheduling",
        meaning: "Deciding which process gets to use the CPU next.",
      },
      {
        term: "memory management",
        meaning: "Tracking which part of RAM belongs to each running program.",
      },
    ],
    analogy:
      "Like a lab manager who assigns computers, desks, and time slots so every student finishes work without colliding.",
    takeaway:
      "The OS is the resource manager that turns raw hardware into a usable computer.",
  },
];

export interface TutorSection {
  heading: string;
  body: string;
}

export interface TutorQuizOption {
  label: string;
  text: string;
  correct: boolean;
  reason: string;
}

export interface TutorMessage {
  id: string;
  role: "student" | "tutor";
  question?: string;
  topic?: string;
  sections?: TutorSection[];
  formula?: string;
  example?: string;
  note?: string;
}

export const TUTOR_INITIAL_QUESTION =
  "How does the ALU work with the Control Unit when executing an ADD instruction?";

export const TUTOR_INITIAL_ANSWER: Record<"en" | "simple" | "mr", TutorMessage> = {
  en: {
    id: "init-en",
    role: "tutor",
    topic: "CPU Architecture",
    sections: [
      {
        heading: "1. Control signals direct the step",
        body: "First, the Control Unit decodes the ADD opcode from the Instruction Register and sends a control signal telling the ALU to perform addition.",
      },
      {
        heading: "2. Operands move from Registers",
        body: "The Control Unit opens the register read paths so operands from R1 and R2 reach the ALU inputs. The result is written back to R1 and status flags are updated.",
      },
    ],
    formula: "R1 ← R1 + R2   |   Flags: Z, C, S, O updated",
    example:
      "If R1 = 5 and R2 = 3, the Control Unit selects ADD, the ALU computes 8, stores 8 back into R1, and sets Zero flag Z = 0.",
    note: "The ALU cannot decide when to run on its own — it depends on timing and control signals from the Control Unit.",
  },
  simple: {
    id: "init-simple",
    role: "tutor",
    topic: "CPU Architecture",
    sections: [
      {
        heading: "Simple version",
        body: "The Control Unit reads the command 'ADD' and presses the '+' mode on the ALU. Registers hand the two numbers to the ALU, and the ALU hands back the sum.",
      },
    ],
    formula: "Read command → Send numbers → Add → Save answer",
    example: "5 + 3 goes into the ALU and 8 comes back to Register R1.",
    note: "Control Unit = manager. ALU = calculator. Registers = quick tray.",
  },
  mr: {
    id: "init-mr",
    role: "tutor",
    topic: "CPU Architecture",
    sections: [
      {
        heading: "1. Control Unit सूचना देतो",
        body: "प्रथम Control Unit Instruction Register मधील ADD opcode decode करतो आणि ALU ला addition करण्यासाठी control signal पाठवतो.",
      },
      {
        heading: "2. Operands आणि निकाल",
        body: "Registers (R1, R2) मधून operands ALU कडे जातात. ALU बेरीज करतो, निकाल R1 मध्ये साठवतो आणि status flags update करतो.",
      },
    ],
    formula: "R1 ← R1 + R2   |   Flags: Z, C, S, O update",
    example:
      "R1 = 5 आणि R2 = 3 असल्यास ALU 8 उत्तर देतो आणि ते पुन्हा R1 मध्ये साठवले जाते.",
    note: "ALU स्वतःहून काम सुरू करू शकत नाही — त्याला Control Unit च्या signals ची गरज असते.",
  },
};

export const TUTOR_CHECK_QUESTION = {
  prompt:
    "Which unit sends the control signal that tells the ALU to perform addition instead of subtraction?",
  options: [
    {
      label: "A",
      text: "Control Unit",
      correct: true,
      reason: "Correct — the Control Unit decodes the opcode and selects the ALU operation.",
    },
    {
      label: "B",
      text: "Memory (RAM)",
      correct: false,
      reason: "Memory stores instructions and data, but does not decode or direct the ALU.",
    },
    {
      label: "C",
      text: "I/O Controller",
      correct: false,
      reason: "I/O handles external devices like keyboards and displays, not ALU opcodes.",
    },
  ] satisfies TutorQuizOption[],
};

export const TUTOR_SUGGESTIONS: Array<{ label: string; answer: TutorMessage }> = [
  {
    label: "How do Registers help?",
    answer: {
      id: "sug-reg",
      role: "tutor",
      topic: "Registers",
      sections: [
        {
          heading: "Why Registers matter",
          body: "Reading from main Memory takes many clock cycles. Registers sit right inside the CPU so the ALU gets operands almost instantly.",
        },
      ],
      formula: "Speed: Registers  >  Cache  >  Memory (RAM)",
      example:
        "During a loop counter increment, keeping the counter in a Register avoids repeated slow trips to RAM.",
      note: "Key registers include PC (next instruction address) and IR (current instruction).",
    },
  },
  {
    label: "Role of status flags",
    answer: {
      id: "sug-flags",
      role: "tutor",
      topic: "ALU Status Flags",
      sections: [
        {
          heading: "Feedback back to the Control Unit",
          body: "After every ALU calculation, flags such as Zero (Z), Carry (C), Sign (S), and Overflow (O) tell the Control Unit what happened so branching instructions work.",
        },
      ],
      formula: "SUB R1, R2  →  if Z = 1 then values are equal",
      example:
        "An if-statement checks equality by subtracting two values and reading whether the Zero flag is 1.",
      note: "Flags are stored inside the CPU status register (PSW / Flag Register).",
    },
  },
];

export type LibraryCategory = "lesson" | "diagram" | "concept" | "note";

export interface LibraryResource {
  id: string;
  title: string;
  category: LibraryCategory;
  subject: string;
  date: string;
  recent?: boolean;
  description: string;
  takeaways: string[];
  href: string;
  openLabel: string;
  previewCode?: string;
}

export const LIBRARY_RESOURCES: LibraryResource[] = [
  {
    id: "lib-cpu-diagram",
    title: "Basic CPU Architecture",
    category: "diagram",
    subject: "Computer Organization",
    date: "Dec 24, 2026",
    recent: true,
    description:
      "Interactive 5-block CPU diagram showing ALU, Control Unit, Registers, Memory, and I/O connections.",
    takeaways: [
      "Control Unit directs ALU, Registers, Memory, and I/O",
      "Registers feed operands straight to the ALU",
    ],
    href: "/explorer",
    openLabel: "Open Diagram",
    previewCode: "CU → ALU / REG / MEM",
  },
  {
    id: "lib-cpu-lesson",
    title: "CPU Data Path Visual Lesson",
    category: "lesson",
    subject: "Computer Organization",
    date: "Dec 23, 2026",
    recent: true,
    description:
      "Diagram-first explanation of instruction fetch, decode, and execute steps in English and Marathi.",
    takeaways: [
      "Fetch reads instruction from Memory into Registers",
      "ALU executes arithmetic and updates status flags",
    ],
    href: "/studio",
    openLabel: "Open Lesson",
    previewCode: "R1 ← R1 + R2",
  },
  {
    id: "lib-alu-bridge",
    conceptId: "alu",
    title: "Arithmetic Logic Unit (ALU) Bridge",
    category: "concept",
    subject: "Digital Logic & COA",
    date: "Dec 21, 2026",
    description:
      "Six-part bilingual concept bridge keeping technical terms (operands, opcode, flags) in English.",
    takeaways: [
      "Operands come from Registers on every clock cycle",
      "Status flags signal Zero, Carry, and Overflow",
    ],
    href: "/concept-bridge",
    openLabel: "Open Bridge",
  } as LibraryResource,
  {
    id: "lib-os-bridge",
    title: "Operating System Resource Notes",
    category: "note",
    subject: "Operating Systems",
    date: "Dec 19, 2026",
    description:
      "Short summary note covering how an Operating System schedules CPU time and manages RAM safely.",
    takeaways: [
      "OS allocates CPU time using scheduling",
      "Each running program becomes a process in Memory",
    ],
    href: "/concept-bridge",
    openLabel: "Open Concept Bridge",
  },
  {
    id: "lib-flags-lesson",
    title: "ALU Status Flags Quick Review",
    category: "lesson",
    subject: "Digital Logic & COA",
    date: "Dec 18, 2026",
    description:
      "Quick breakdown of Zero, Carry, Sign, and Overflow flags with a branching example.",
    takeaways: [
      "SUB sets Z = 1 when both operands are equal",
      "Control Unit reads flags to make branch decisions",
    ],
    href: "/tutor",
    openLabel: "Ask AI Tutor",
  },
];
