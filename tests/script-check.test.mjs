import assert from "node:assert/strict";
import {
  checkConceptBridgeScript,
  checkTextMatchesScript,
  checkTutorAnswerScript,
} from "../lib/ai/script-check.ts";

// English always passes
assert.equal(checkTextMatchesScript("Hello ALU world", "en").ok, true);

// Valid Marathi in Devanagari keeping technical terms & product names in English
assert.equal(
  checkTextMatchesScript(
    "AI आणि ChatGPT मध्ये कधीकधी bias किंवा hallucination होऊ शकते, तसेच ALU गणना करतो.",
    "mr"
  ).ok,
  true
);

// Romanized Marathi rejected
assert.equal(
  checkTextMatchesScript("ALU ha CPU cha mahatvacha bhag ahe jo ganit karto", "mr").ok,
  false
);

// Wrong Indian script (Tamil) leaked into Marathi rejected
assert.equal(
  checkTextMatchesScript("जेव्हा கணினி ला बेरीज करायची असते तेव्हा ALU काम करतो.", "mr").ok,
  false
);

// Hindi Devanagari passes; Romanized Hindi fails
assert.equal(
  checkTextMatchesScript("ALU कंप्यूटर के अंदर गणित और तुलना करता है।", "hi").ok,
  true
);
assert.equal(
  checkTextMatchesScript("ALU computer ke andar ganit karta hai.", "hi").ok,
  false
);

// Gujarati script passes; Romanized Gujarati fails
assert.equal(
  checkTextMatchesScript("ALU એ CPU નો મહત્વનો ભાગ છે જે ગણતરી કરે છે.", "gu").ok,
  true
);
assert.equal(
  checkTextMatchesScript("ALU e CPU no mahatvano bhag chhe.", "gu").ok,
  false
);

// Kannada script passes; Romanized Kannada fails
assert.equal(
  checkTextMatchesScript("ALU ಎಂಬುದು CPU ನ ಪ್ರಮುಖ ಭಾಗವಾಗಿದೆ ಮತ್ತು ಲೆಕ್ಕಾಚಾರ ಮಾಡುತ್ತದೆ.", "kn").ok,
  true
);
assert.equal(
  checkTextMatchesScript("ALU embudu CPU na pramukha bhagavagide.", "kn").ok,
  false
);

// Concept Bridge catches Romanized analogy/takeaway
assert.equal(
  checkConceptBridgeScript(
    {
      localized: "ALU गणना करतो आणि निकाल देतो.",
      analogy: "ALU is like a calculator on your desk.",
      takeaway: "ALU म्हणजे मुख्य गणकयंत्र.",
      terms: [{ term: "ALU" }],
    },
    "mr"
  ).ok,
  false
);

assert.equal(
  checkConceptBridgeScript(
    {
      localized: "ALU गणना करतो आणि निकाल देतो.",
      analogy: "ALU हे टेबलावरील कॅल्क्युलेटरसारखे असते.",
      takeaway: "ALU म्हणजे CPU मधील मुख्य भाग.",
      terms: [{ term: "ALU" }],
    },
    "mr"
  ).ok,
  true
);

// Tutor checks all reply text combined (fromDocument + generalKnowledge + note + practiceQuestion),
// ignoring brackets, [Page n], numbers, punctuation & empty fields (min 40% target script)
assert.equal(
  checkTutorAnswerScript(
    {
      fromDocument: {
        explanation:
          "आर्टिफिशियल इंटेलिजन्स (Artificial Intelligence) म्हणजे मशीनमधील बुद्धिमत्ता. [Page 1] 123 + 456 = 579!",
        steps: ["पहिली पायरी (Input Data)", "दुसरी पायरी (Training Model)"],
        example: "",
        takeaway: null,
      },
      generalKnowledge: {
        explanation: "चॅटजीपीटी (ChatGPT) हे याचे उदाहरण आहे.",
        steps: [],
        example: null,
        takeaway: "मुख्य मुद्दा म्हणजे शिकणे.",
      },
      note: "   ",
      practiceQuestion: "आर्टिफिशियल इंटेलिजन्स (AI) म्हणजे काय?",
    },
    "mr"
  ).ok,
  true
);

// Tutor rejects when combined reply is mostly Romanized (< 40% Devanagari)
assert.equal(
  checkTutorAnswerScript(
    {
      fromDocument: {
        explanation:
          "AI mhanje computer systems ani machines dwara manavi buddhimatta simulate karne hoy.",
        steps: ["Step ek: data ghene ani process karne."],
        example: "ChatGPT sarkhe tools vapartat [Page 2].",
        takeaway: "AI khup upyogi ahe.",
      },
      generalKnowledge: null,
      note: null,
      practiceQuestion: null,
    },
    "mr"
  ).ok,
  false
);

// Tutor ignores brackets & [Page n] tags (4 Devanagari, 6 Latin => 40% passes)
assert.equal(
  checkTutorAnswerScript(
    {
      fromDocument: {
        explanation: "मराठ (Artificial Intelligence) abcdef [Page 12] [extra info] 999!!!",
        steps: [],
        example: null,
        takeaway: null,
      },
      generalKnowledge: null,
      note: null,
      practiceQuestion: null,
    },
    "mr"
  ).ok,
  true
);

// Tutor fails just below 40% boundary (3 Devanagari, 6 Latin => 33%)
assert.equal(
  checkTutorAnswerScript(
    {
      fromDocument: {
        explanation: "मरा (AI) abcdef [Page 12] 999!!!",
        steps: [],
        example: null,
        takeaway: null,
      },
      generalKnowledge: null,
      note: null,
      practiceQuestion: null,
    },
    "mr"
  ).ok,
  false
);

assert.equal(
  checkTutorAnswerScript(
    {
      fromDocument: {
        explanation: "एएलयू (ALU) बेरीज आणि तुलना करतो.",
        steps: ["इनपुट घेतो", "गणना करतो", "निकाल देतो"],
        example: "जसे की ५ + ३ = ८.",
        takeaway: "एएलयू (ALU) ला कंट्रोल युनिट (Control Unit) ची गरज असते.",
      },
      generalKnowledge: null,
      note: null,
      practiceQuestion: "एएलयू चे मुख्य काम कोणते आहे?",
    },
    "mr"
  ).ok,
  true
);

// Long Marathi reply tolerates 1 stray wrong-script character
assert.equal(
  checkTextMatchesScript(
    "एएलयू हा संगणकाच्या सीपीयू मधील अत्यंत महत्त्वाचा भाग असून तो सर्व गणितीय आणि तार्किक गणना अचूकपणे पूर्ण करतो आणि निकाल स्टोअर करतो अ.",
    "mr"
  ).ok,
  true
);
assert.equal(
  checkTextMatchesScript(
    "एएलयू हा संगणकाच्या सीपीयू मधील अत्यंत महत्त्वाचा भाग असून तो सर्व गणितीय आणि तार्किक गणना अचूकपणे पूर्ण करतो आणि निकाल स्टोअर करतो க.",
    "mr"
  ).ok,
  true
);
// Two wrong-script chars still rejected
assert.equal(
  checkTextMatchesScript(
    "एएलयू हा संगणकाच्या सीपीयू मधील अत्यंत महत्त्वाचा भाग असून तो सर्व गणितीय आणि तार्किक गणना अचूकपणे पूर्ण करतो आणि निकाल स्टोअर करतो கண.",
    "mr"
  ).ok,
  false
);

console.log("SCRIPT_CHECK_TESTS_PASSED");
