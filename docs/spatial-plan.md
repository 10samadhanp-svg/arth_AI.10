# ArthAI — Spatial Diagram Narration Plan (Stage 19)

Extends the existing **Interactive Diagram Explorer** (`/explorer/[diagramId]`) and **AI Tutor** (`/tutor`) with zero duplicate explorers and zero database migrations.

## What Already Existed (Reused)
- `POST /api/diagram/analyze`: normalized `bbox` (`0..1`), `box_2d` conversion, `components`, `connections` (with `path`, `style`, `heads`, `direction`), `narration`, `warnings`.
- `components/features/explorer/diagram-explorer-view.tsx` & `connection-arrows.tsx`: centered zoomable container holding image + SVG arrows + percentage-positioned transparent buttons.
- `POST /api/tutor/chat`: document-grounded AI Tutor with ownership checks, citations, and Marathi/Hindi/Gujarati/Kannada script checks.

## Added in Stage 19 (Autopilot)
- **Context transfer by ID only (19E):**
  - The browser sends only `{ documentId, diagramId, selectedComponentId, language }` — never trusting component descriptions from the client.
  - `POST /api/tutor/chat` verifies ownership of `diagramId` (`404` if owned by another user), loads the saved analysis, highlights `selectedComponentId` + its exact connections, and includes it in the tutor's `diagramJson`.
  - `/tutor` displays a removable context chip showing the linked diagram and component name.
- **Component navigation & hiding wrong boxes (19C/19F):**
  - Previous/Next component buttons in the Diagram Explorer panel for keyboard and 390px touch use.
  - Hide wrong box control with a one-click restore button so students can ignore inaccurate detections.
- **Low-confidence warning & source transparency (19D):**
  - Explicit uncertainty warning when `confidence === "low"` (confidence is treated as a hint, not proof).
  - Kept existing saved diagrams working seamlessly (no schema change).

## Demo Script
1. Open a saved CPU diagram in `/explorer/[diagramId]`.
2. Select **ALU** (click on canvas or press Next part).
3. Click **Ask AI Tutor about ALU** — `/tutor` opens with the removable context chip.
4. Ask "How does the ALU work with the Control Unit?" and switch to Marathi.
5. Note any low-confidence warnings or dashed untraced routes.
