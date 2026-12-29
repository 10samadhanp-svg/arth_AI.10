# ArthAI: Stages 11–20 Manual

For one beginner developer using Antigravity. Put this file in your project as `docs/stages-11-20.md`. It continues `docs/manual.md`.

## How to use this manual

Do one stage at a time, in this order. For each stage:

1. Save your work and make a branch.
2. Paste the prompt into Antigravity.
3. Read the plan. Approve it only if you understand which files change.
4. Test every checkbox yourself.
5. Commit, then merge into your main branch.

```bash
git add .
git commit -m "working before stage N"
git checkout -b stage-N
```

When the stage passes:

```bash
git add .
git commit -m "feat: stage N"
git checkout main
git merge stage-N
```

Your main branch may be called `master`; check with `git branch`. Never commit `.env.local`. **Git restores code, not your database**, so database changes must only add things, using new migration files.

**If your demo is close, stop after Stage 11** and demo only what passes.

## Rules for every stage

Add this to `AGENTS.md` once:

```text
Do not break working features. Do not edit old migrations or disable RLS. New database changes go in new migration files; show me the SQL and do not run it yourself. Do not change unrelated files. Keep AI keys on the server. Follow the existing Stitch design. Show a plan and wait before editing. After changes run lint, tsc --noEmit and build. Never say something works unless you tested it; list what you did not test.
```

## Stage 11: Fix and measure

**Goal:** a stable app before adding anything.

```text
ArthAI, Stage 11. Read AGENTS.md and docs/manual.md. First only report:
1. Do these still fail, and why: Marathi tutor replies, quiz generation, the missing Download button?
2. List all demo and mock content and what depends on it.
3. Measure upload processing, diagram analysis, tutor, quiz and audio time, split into database, AI call and other.
Then propose fixes by priority and wait.
```

- [ ] Login → upload → diagram → tutor → quiz → library works
- [ ] Timings are written down for Stage 12

## Stage 12: Faster feel

**Goal:** less waiting. Delay can be reduced, not removed.

```text
ArthAI, Stage 12. Using the Stage 11 timings: stream tutor answers, reuse saved analyses, explanations and audio, remove repeated database queries, send only the relevant pages to the AI, and show progress steps. Keep answer checks, language checks and citations. Report before and after timings from a production build.
```

- [ ] Tutor text starts appearing sooner
- [ ] Page numbers and Marathi replies still work

## Stage 13: Learners at every level

```text
ArthAI, Stage 13. Add a learning level (Beginner, Intermediate, Advanced) that the student can change at any time. Make branch and semester optional and allow other subjects. The level changes explanation depth and quiz difficulty, never the facts. Existing accounts default to Intermediate.
```

- [ ] The same question gives clearly different depth at each level
- [ ] Old accounts still sign in

## Stage 14: Larger documents

Supabase's free plan allows at most **50 MB per file** and 1 GB of total storage (checked December 2026).

```text
ArthAI, Stage 14. Raise the upload limit to 50 MB in the UI, server checks and bucket (new migration or exact dashboard steps). Process up to 100 pages in batches that can resume after failure. Send only relevant pages to the AI. Warn when storage or AI quota is low.
```

- [ ] A 40 MB PDF finishes; a 55 MB file is rejected clearly
- [ ] Refreshing during processing does not restart from page 1

## Stage 15: Video learning

Do links first (15A), test, then uploads (15B). Gemini's YouTube link feature is in preview, takes public videos only, and has a free limit of 8 hours a day.

```text
ArthAI, Stage 15A. Read the current Gemini video docs. Let a student paste a public YouTube link. Produce timestamped sections and key points, save them once, and let the AI Tutor answer from them with timestamps. Reject private or invalid links and set a length limit. Say that points may be missed.

ArthAI, Stage 15B (only after 15A passes). Accept a video file up to 50 MB. Upload to private storage, have the server send it to the Gemini Files API, then produce the same timestamped output. Do not pass the file through an API request body. Delete the stored video after successful analysis, and tell the student.
```

- [ ] Timestamps match what is said in the video
- [ ] A private link shows a clear error

## Stage 16: Learn from quiz mistakes

```text
ArthAI, Stage 16. Tag each quiz question with a topic and save each attempt. A topic is weak when recent answers are mostly wrong (propose a simple rule). Offer buttons to explain it, open a concept bridge, or view a diagram. Generated diagrams are structured nodes and links drawn by the app, built only from the student's material and labelled "AI-generated". Create them only when the student asks.
```

- [ ] Wrong answers mark the correct topic
- [ ] The generated diagram matches the document

## Stage 17: Daily tracker and revision

```text
ArthAI, Stage 17. Show quizzes attempted per topic per day and topics studied today, using India time (Asia/Kolkata). Mark a topic "learned" only after the student passes a short quiz. Suggest revision after 1, 3 and 7 days. Revision gives a short summary from saved content and three questions.
```

- [ ] An attempt just after midnight counts on the new day
- [ ] A chat alone does not mark a topic learned

## Stage 18: Tutor as study coach

```text
ArthAI, Stage 18. Let the tutor use the student's level, weak topics and due revisions. It may suggest one next action, shown as a button chosen from a fixed list: open diagram, concept bridge, quiz, audio, revise. The app checks the action and ownership. The tutor never takes an action without a click.
```

- [ ] Every suggested button opens the right thing
- [ ] No suggestion appears for unavailable features

## Stage 19: Spatial Diagram Narration with AI Tutor

This **extends your existing Diagram Explorer**. Do not build a second one. Send one prompt at a time.

### Two ideas to understand

- **Normalized coordinates:** a box is stored as fractions from 0 to 1. `x = 0.35` means 35% from the image's left edge. So boxes stay aligned at any screen size.
- **Context transfer:** the browser sends only IDs, such as "diagram 7, component ALU". The server loads the real details itself, so nobody can fake them.

### 19A: Plan only

```text
ArthAI, Stage 19A. Act as a senior AI product architect, UI/UX designer and full-stack engineer. Read AGENTS.md, docs/manual.md, this Stage 19 section, and the existing diagram and tutor code. Write docs/spatial-plan.md and change no code.

Feature: Spatial Diagram Narration inside the Interactive Diagram Explorer. It analyses the student's actual diagram, finds components, their positions and visible connections, highlights the selected one, explains it, narrates it, and shares that context with the AI Tutor. The two must feel like one learning experience.

Cover: what already exists and will be reused; UI layout and component hierarchy; AI workflow; JSON schema; overlay and scaling method; tutor integration and context transfer; API contracts (reuse existing routes, no duplicate services); database changes; errors; small stages for one beginner; tests with a CPU diagram; a demo script. Stack: Next.js App Router, TypeScript, Tailwind, shadcn/ui, Lucide, Gemini, Supabase, PDF.js. Keep the existing Stitch design. MVP first.
```

### 19B: Analysis and data

The stored shape (an example only; real values come from the image):

```json
{
  "components": [{
    "id": "alu",
    "name": "Arithmetic Logic Unit",
    "type": "processing_unit",
    "bbox": { "x": 0.35, "y": 0.40, "width": 0.25, "height": 0.15 },
    "explanation": "Performs arithmetic and logical operations.",
    "evidence": "Box labelled ALU",
    "confidence": 0.95
  }],
  "connections": [{
    "from": "control_unit",
    "to": "alu",
    "direction": "forward",
    "label": null,
    "status": "uncertain"
  }]
}
```

```text
ArthAI, Stage 19B. Following docs/spatial-plan.md, extend diagram analysis to return components and connections in the schema from this manual. Check the current Gemini docs for its bounding box format and convert to x, y, width, height between 0 and 1. Validate with Zod: boxes inside the image, unique IDs, connections pointing to existing IDs. Connection status is "visible" only when a line or arrow is seen, otherwise "uncertain"; never infer from closeness. Do not invent labels. Save the result and do not re-analyse unless asked. Old saved diagrams must still open.
```

- [ ] Boxes sit on the right parts
- [ ] No connection appears that is not in the picture

### 19C: Interactive canvas

```text
ArthAI, Stage 19C. Show the original diagram with selectable regions. Put image and overlay in one container so zoom, pan and reset move them together. Selecting a component uses a thick outline and a text label, not colour alone, and highlights only its stored connections; draw uncertain ones dashed with a legend. Add previous, next, reset selection, keyboard access and touch support at 390px width. If there is no line geometry, highlight related boxes and do not draw invented paths.
```

- [ ] Boxes stay aligned after zoom and window resize
- [ ] Tab and Enter select components

### 19D: Information panel and narration

```text
ArthAI, Stage 19D. For the selected component show name, simple explanation, purpose, how it works, visible connections, importance and one takeaway, in the student's language and level. Say which parts come from the diagram, the document, or general AI knowledge. Add audio using the existing audio service and saved explanations. Show an uncertainty message for low confidence; treat confidence as a hint, not proof.
```

- [ ] Explanation changes with the selected component
- [ ] Replaying audio does not generate it again

### 19E: Connect the AI Tutor

The browser sends only this:

```json
{
  "documentId": "uuid",
  "pageNumber": 5,
  "diagramId": "uuid",
  "selectedComponentId": "alu",
  "language": "mr"
}
```

```text
ArthAI, Stage 19E. Add "Ask AI Tutor about <component>". Send only the IDs and language above. The server checks ownership, then loads the component, its connections, relevant page text, learning level and recent messages. The tutor shows a context chip the student can remove, cites pages, keeps technical terms in English, uses analogies when helpful, and says when the diagram or document cannot confirm something. Keep context for follow-ups. Reuse /api/tutor/chat or its existing equivalent.
```

- [ ] "How does the ALU work with the Control Unit?" answers without naming the diagram
- [ ] "Explain it in Marathi" works without uploading again
- [ ] Selecting Registers changes the tutor context
- [ ] Another student's IDs are refused

### 19F: Reliability and testing

```text
ArthAI, Stage 19F. Handle blurry images, overlapping labels, several diagrams on one page (let the student choose), no visible connections, invalid coordinates, missing page text, quota errors, and clicks on unidentified areas. Let the student report or hide a wrong box. Add accessible names for components. Test English, Marathi, Hindi, Gujarati and Kannada where available and report which were not checked by a reader of that language. Write results in docs/test-report.md.
```

| Test | Expected result |
|---|---|
| Clear CPU diagram | Main parts found and aligned |
| Blurry photo | Warning, no confident guesses |
| Diagram without lines | No connections claimed |
| AI quota error | Clear message; saved analysis still opens |
| Question not covered | Tutor says it cannot confirm |

### Demo script

1. "A diagram can be hard to understand from text alone."
2. Open your tested CPU diagram and select **ALU**.
3. Play the explanation.
4. Press **Ask AI Tutor about ALU** and ask how it works with the Control Unit.
5. Ask for Marathi.
6. Say: "Unclear connections are marked uncertain, and students can check the source."

Analyse the diagram before the demo, so you are not waiting for the AI. Demo only what you tested.

## Stage 20: Modern interface

**Goal:** a sharp, high-tech study studio. Only the look changes: no API, database or feature changes. Do it after Stage 11, one screen at a time. This stage replaces the Stitch styling, but keeps its page layout and navigation.

**Design direction**

- **Idea:** a diagram lab. The one memorable effect is that selecting a part lights up its connections.
- **Colours:** ink navy `#101B36`, ArthAI blue `#2F5EA8`, signal cyan `#19B5CC`, amber `#E9A23B` for weak topics, paper `#F4F7FB`, white.
- **Fonts:** Anek Latin, with Anek Devanagari, Gujarati and Kannada, so all languages look like one app.
- **Surfaces:** dark canvas for diagrams, light and calm pages for reading.
- **Motion:** only in response to a click, and respect reduced-motion settings.

### 20A: Preview first

```text
ArthAI, Stage 20A. Read the current UI and this Stage 20 section. Redesign only the dashboard as a preview using the colours, fonts and rules in the manual. The diagram is the centre of the page, with upload and "continue learning" beside it. Avoid identical card grids, decorative gradients, glow everywhere and all-capital labels. Use real data and existing components. Change no logic. Show a plan and wait.
```

- [ ] You like the dashboard before any other page changes

### 20B: Shared style

```text
ArthAI, Stage 20B. Turn the approved dashboard style into shared tokens and components: buttons, inputs, panels, sidebar, loading, empty and error states. Load fonts with next/font. Change no logic.
```

- [ ] Buttons and forms still work on every page

### 20C: One screen at a time

```text
ArthAI, Stage 20C. Restyle only the <screen name> page with the shared components. Keep every button, field and data connection. Report anything you could not keep.
```

Order: Diagram Explorer, AI Tutor, Visual Studio, Library, Concept Bridge, login and home, teacher insights. Test and commit after each.

### 20D: Quality check

```text
ArthAI, Stage 20D. Check every page at 390px, 768px and desktop: no sideways scrolling, readable contrast, visible keyboard focus, labelled controls, Marathi text not clipped, and no noticeable slowdown. Report first, then fix after approval.
```

- [ ] Your full demo path works exactly as before
