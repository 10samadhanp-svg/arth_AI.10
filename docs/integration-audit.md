# ArthAI Integration Audit

**Branch:** `integration`  
**Mode:** Audit only — no source code was modified and no SQL was executed.  
**Date:** 2027-01-01

> **Verification honesty note:** Only read-only code inspection and the 14 pure-logic unit tests (`node --test tests/*.test.mjs`, all 14 passed) were executed. No dev server, browser flow, Supabase database/storage call, microphone flow, audio playback, or live Gemini API call was run. Anything requiring runtime execution is marked **`not verified`**, **`partial`**, or **`missing`** — never claimed as working.

---

## 1. Reference Files Check

### Files in `docs/` (all read in full)
| File | Status | Notes |
| --- | --- | --- |
| [`docs/integration-spec.md`](file:///C:/Users/Samadhan/arthai/docs/integration-spec.md) | Present (587 lines) | Master instructions. States this repo's existing UI/palette is the visual source of truth, not the PDF/MD aesthetic. |
| [`docs/ARTHAI_PROJECT_CONTEXT.md`](file:///C:/Users/Samadhan/arthai/docs/ARTHAI_PROJECT_CONTEXT.md) | Present (43 lines) | Context from the *other* Vite/Express/`msedge-tts` codebase — functional reference only. |
| [`docs/basic idea of web site.pdf`](file:///C:/Users/Samadhan/arthai/docs/basic%20idea%20of%20web%20site.pdf) | Present (35 pages, text extracted) | Full product vision & corrected 4-phase plan — functional reference only. |

### Missing or relocated reference files
- **`arth_AI.10-main.zip` (missing from `docs/`):** Referenced in `docs/integration-spec.md` as source file #1. Per the note at the top of `docs/integration-spec.md`, this repository itself is the app to modify. (Note: `arthai.zip` and `arthai-frontend.zip` are present in the repo root, not inspected.)
- **`supabase/migrations/001_init.sql` (missing):** Referenced in comments inside `002_stage4_grants.sql`, `003_stage9d_doubts_grants.sql`, `007_unified_upload.sql`, `009_learning_log.sql`, and `010_guided_tours.sql`, but only migrations `002`–`010` exist in `supabase/migrations/`.
- **Other files in `doc/` (not `docs/`, noted for completeness):** `doc/integration-spec.md` is byte-identical (same SHA-256 hash) to `docs/integration-spec.md`. `doc/ARTHAI — Beginner's Step-by-Step Development Manual.md` (referenced in `AGENTS.md`), `doc/ArthAI_Stages_11-20_Manual.md`, and `doc/autopilot-log.md` exist in `doc/` and were not treated as `docs/` inputs.

---

## 2. Executive Answers to Required Questions

### Do STEM Labs, 3D, and Quick Notes exist?
| Feature | Exists? | Evidence |
| --- | --- | --- |
| **STEM Labs** (`/explore`, Ohm's Law, Logic Gates, CPU Instruction Cycle, biological models, `/apply`) | **No (`missing`)** | `0` code hits for `ohm`, `logic.?gate`, `instruction.?cycle`, `virtual.?lab`, `career`, `heart`. No `/explore` or `/apply` routes exist under `app/`. |
| **Interactive 3D** (Three.js, WebGL, 3D Heart, etc.) | **No (`missing`)** | `0` code hits for `three`, `webgl`, `3d`, `heart`. `three` is not in `package.json`. |
| **Quick Notes** (dedicated quick notes with create/edit/rename/favorite/tags & direct dashboard access) | **No standalone system (`partial` overlap)** | `0` code hits for `quick.?note`. Closest existing feature is `study_bundles` with `itemType: "note"` in [`components/features/library/library-view.tsx`](file:///C:/Users/Samadhan/arthai/components/features/library/library-view.tsx) and [`lib/bundles/snapshot.ts`](file:///C:/Users/Samadhan/arthai/lib/bundles/snapshot.ts), which saves AI Tutor answers read-only under a "Saved Notes" tab in `/library` (search/sort/delete/offline download, but no freeform note creation, editing, renaming, or favorites). |

### How audio is generated and played right now
1. **Server TTS (Gemini TTS, NOT `msedge-tts`):**
   - Route: [`app/api/audio/generate/route.ts`](file:///C:/Users/Samadhan/arthai/app/api/audio/generate/route.ts) → `generateSpeechWithGeminiTts()` in [`lib/ai/gemini.ts`](file:///C:/Users/Samadhan/arthai/lib/ai/gemini.ts).
   - Uses `@google/genai` with `apiVersion: "v1beta"`, env var `GEMINI_TTS_MODEL`, `responseModalities: ["AUDIO"]`, and hardcoded prebuilt voice `"Kore"`. Sends text verbatim (no prompt wrapper, since Gemini TTS reads instructions aloud) and does **not** pass a locale parameter to Gemini.
   - Text is cleaned by `sanitizeForSpeech()` / `buildTutorSpeechText()` in [`lib/audio/tts-text.ts`](file:///C:/Users/Samadhan/arthai/lib/audio/tts-text.ts) (strips `[Page n]`/markdown, converts math symbols to spoken words in `en/mr/hi/gu/kn`, caps at `MAX_TTS_CHARS = 3000`).
   - Raw PCM output is wrapped into a 44-byte RIFF/WAVE header via `ensureWavBytes()` (`24000 Hz` default mono 16-bit PCM).
   - Cached in private Supabase Storage bucket `documents` at `{userId}/{docId}/audio/{sha256}.wav` (or `{userId}/audio/{sha256}.wav` when no `document_id`) and returned as a 1-hour signed URL (`createSignedUrl(..., 3600)`).
   - Rate-limited by `AUDIO_DAILY_LIMIT = 10` per UTC day (`kind: "audio_tts"`) via [`lib/api/quota.ts`](file:///C:/Users/Samadhan/arthai/lib/api/quota.ts) (checked before Gemini, bumped only after upload succeeds; cached hits skip quota).
   - Supported target IDs: saved Concept Bridge explanation (`explanationId` + `part`/`nodeId`), saved AI Tutor assistant message (`messageId`), or saved diagram component (`diagramId` + `componentId` + `language`).
   - **Bug spotted:** [`components/features/explorer/diagram-explorer-view.tsx`](file:///C:/Users/Samadhan/arthai/components/features/explorer/diagram-explorer-view.tsx) hardcodes `language: "en"` when requesting component audio.
   - **Timing metadata:** **None.** Gemini TTS returns audio bytes only — no word-boundary or sentence-level timing metadata exists anywhere in the repo (`0` hits for `msedge` or `WordBoundary`).
2. **Client Audio Player:**
   - [`components/learning/audio-player.tsx`](file:///C:/Users/Samadhan/arthai/components/learning/audio-player.tsx) renders a plain inline bordered `<audio>` bar with Play/Pause, a `<input type="range">` seek slider, time labels, and a playback-speed `<select>` (`0.75×`, `1×`, `1.25×`, `1.5×`).
   - Used inline in Concept Bridge, Diagram Explorer, Library, Offline view, and AI Tutor.
   - **Missing from player:** floating bottom-center dock, dotted audio-reactive waveform, current-sentence caption, expandable transcript, ±10s rewind/forward, microphone button, audio bookmarking, interrupt/resume, sentence-level seeking, and shared synchronization context.
   - Browser fallback: `window.speechSynthesis` fallback exists in [`components/features/tutor/tutor-view.tsx`](file:///C:/Users/Samadhan/arthai/components/features/tutor/tutor-view.tsx) and [`components/features/explorer/diagram-explorer-view.tsx`](file:///C:/Users/Samadhan/arthai/components/features/explorer/diagram-explorer-view.tsx) when the TTS API fails.
3. **Voice input (STT):**
   - [`components/features/tutor/tutor-view.tsx`](file:///C:/Users/Samadhan/arthai/components/features/tutor/tutor-view.tsx) uses `MediaRecorder` (max 30s) → [`lib/audio/wav-recorder.ts`](file:///C:/Users/Samadhan/arthai/lib/audio/wav-recorder.ts) downsamples to 16 kHz mono WAV → `POST /api/tutor/transcribe` ([`app/api/tutor/transcribe/route.ts`](file:///C:/Users/Samadhan/arthai/app/api/tutor/transcribe/route.ts)) → `transcribeAudioWithGemini()` in [`lib/ai/gemini.ts`](file:///C:/Users/Samadhan/arthai/lib/ai/gemini.ts).
   - Rate-limited to `TRANSCRIBE_DAILY_LIMIT = 40` per day.
   - Only available in the AI Tutor composer (inserts text for review; does not auto-send, interrupt narration, or navigate the app). No Web `SpeechRecognition` (`0` hits) and no platform-wide mic.

### Environment Variables (names only — values not inspected)
All 7 keys from [`.env.example`](file:///C:/Users/Samadhan/arthai/.env.example) are present and non-empty in `.env.local`:
`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`, `GEMINI_API_KEY`, `GEMINI_VISION_MODEL`, `GEMINI_TEXT_MODEL`, `GEMINI_TTS_MODEL`.

---

## 3. Feature-by-Feature Audit

Status legend:
- **`working`** — executed and passed in this audit (unit tests only).
- **`not verified`** — code exists and appears complete structurally, but was not executed against a live server, browser, Supabase, or Gemini.
- **`partial`** — part of the requested feature exists, with specific gaps vs. `docs/integration-spec.md`.
- **`missing`** — not implemented in this repo.

| # | Requested Feature (`docs/integration-spec.md`) | Status | Key File Paths | Notes / Gaps |
| --- | --- | --- | --- | --- |
| 1 | Visual identity preservation (navy/blue Anek theme) | `not verified` | [`app/globals.css`](file:///C:/Users/Samadhan/arthai/app/globals.css), [`components/layout/app-shell.tsx`](file:///C:/Users/Samadhan/arthai/components/layout/app-shell.tsx), [`components/layout/sidebar.tsx`](file:///C:/Users/Samadhan/arthai/components/layout/sidebar.tsx) | Original app uses `#101b36` sidebar/canvas, `#2f5ea8` primary, `#f4f7fb` surface, Anek fonts. Must be preserved (do **not** import the PDF/MD limestone/Lora/dot-matrix aesthetic). |
| 2 | Auth, roles & ownership/RLS helpers | `not verified` | `app/login/*`, `app/register/*`, `proxy.ts`, `lib/api/auth.ts`, `lib/supabase/*` | Student & teacher login/register routes exist; server routes use `requireUser()` + `user_id` filters. Live auth/RLS not tested. |
| 3 | Independent language & difficulty preferences | `partial` | [`components/features/settings/settings-view.tsx`](file:///C:/Users/Samadhan/arthai/components/features/settings/settings-view.tsx), [`app/api/profile/route.ts`](file:///C:/Users/Samadhan/arthai/app/api/profile/route.ts), [`lib/ai/schemas.ts`](file:///C:/Users/Samadhan/arthai/lib/ai/schemas.ts), [`supabase/migrations/004_ui_language.sql`](file:///C:/Users/Samadhan/arthai/supabase/migrations/004_ui_language.sql) | UI language (`en/mr/hi`, cookie + `profiles.ui_language`) is separate from written explanation language (`en/mr/hi/gu/kn`, `profiles.preferred_language`). **Missing:** separate **spoken audio language** setting and persisted **explanation difficulty** setting (`simple`/`standard`/`technical` exists only per request, and labels differ from spec's `simple`/`intermediate`/`advanced`). |
| 4 | Document upload & processing (PDF/JPG/PNG/OCR) | `partial` | [`components/features/upload/unified-upload-box.tsx`](file:///C:/Users/Samadhan/arthai/components/features/upload/unified-upload-box.tsx), [`lib/documents/process-client.ts`](file:///C:/Users/Samadhan/arthai/lib/documents/process-client.ts), [`lib/documents/file-signature.ts`](file:///C:/Users/Samadhan/arthai/lib/documents/file-signature.ts), [`app/api/documents/route.ts`](file:///C:/Users/Samadhan/arthai/app/api/documents/route.ts), [`app/api/documents/[id]/process/route.ts`](file:///C:/Users/Samadhan/arthai/app/api/documents/%5Bid%5D/process/route.ts) | Supports PDF/JPG/PNG (max 50 MB, 100 pages) with client `pdfjs-dist` + `tesseract.js` + server Gemini Vision fallback, plus MP4/WebM/MOV video, YouTube/web links, and pasted text. **Missing:** material classification (textbook vs. schedule/timetable vs. question paper), event/date planner extraction, audio file upload (`.mp3`/`.wav`/`.m4a`). |
| 5 | Pure-logic helpers (14 unit test suites) | `working` | `tests/*.test.mjs`, `lib/bundles/snapshot.ts`, `lib/learning/coach.ts`, `lib/concept/map-layout.ts`, `lib/ai/diagram.ts`, `lib/doubts/privacy.ts`, `lib/i18n/*`, `lib/learning/calendar.ts`, `lib/ai/quiz.ts`, `lib/ai/retrieval.ts`, `lib/net/safe-fetch.ts`, `lib/net/html-text.ts`, `lib/ai/script-check.ts`, `lib/learning/topics.ts`, `lib/audio/tts-text.ts`, `lib/video/youtube.ts` | Ran `node --test tests/*.test.mjs`: **14/14 passed** (0 failed). Does not test React UI, API routes, Supabase, or Gemini. |
| 6 | Side-by-side Document Studio & AI teaching board | `missing` (layout) / `partial` (viewer) | [`app/(student)/studio/[documentId]/page.tsx`](file:///C:/Users/Samadhan/arthai/app/(student)/studio/%5BdocumentId%5D/page.tsx), [`components/features/studio/document-studio-view.tsx`](file:///C:/Users/Samadhan/arthai/components/features/studio/document-studio-view.tsx) | Currently a single-panel page viewer with **"Page image" vs. "Extracted text" tabs** — no zoom controls, no side-by-side resizable layout, no structured AI teaching board on the right (definitions/formulas/examples/analogies/flashcards/prerequisites), no passage-level sync, and no audio player. |
| 7 | Floating audio dock (waveform, captions, transcript, controls) | `missing` | [`components/learning/audio-player.tsx`](file:///C:/Users/Samadhan/arthai/components/learning/audio-player.tsx) | Only a basic inline `<audio>` box exists. Missing floating bottom-center dock, dotted speech-reactive waveform, current-sentence display, expandable transcript, ±10s skip, mic trigger, bookmark button, interrupt/resume, and collapse/expand states. |
| 8 | Shared voice–visual sync engine (`SyncContext`) | `missing` | — | No shared context connects audio position, transcript highlight, teaching board, document page/passage, diagram component, STEM controls, or quiz narration. |
| 9 | Real narration & transcript timing synchronization | `missing` | [`app/api/audio/generate/route.ts`](file:///C:/Users/Samadhan/arthai/app/api/audio/generate/route.ts), [`lib/ai/gemini.ts`](file:///C:/Users/Samadhan/arthai/lib/ai/gemini.ts) | Gemini TTS returns WAV bytes with zero timing/alignment metadata. No segment timing store or honest estimated-alignment engine exists. |
| 10 | Audio generation for lessons & follow-up Q&A | `partial` | [`app/api/audio/generate/route.ts`](file:///C:/Users/Samadhan/arthai/app/api/audio/generate/route.ts), [`lib/audio/tts-text.ts`](file:///C:/Users/Samadhan/arthai/lib/audio/tts-text.ts) | Generates cached WAVs for Concept Bridge explanations, AI Tutor messages, and diagram components. Does **not** generate narrated lesson scripts for uploaded documents, caps speech at `3000` chars, has a `10/day` limit, and explorer hardcodes `language: "en"`. |
| 11 | Microphone & spoken interaction (interrupt/resume) | `partial` | [`components/features/tutor/tutor-view.tsx`](file:///C:/Users/Samadhan/arthai/components/features/tutor/tutor-view.tsx), [`lib/audio/wav-recorder.ts`](file:///C:/Users/Samadhan/arthai/lib/audio/wav-recorder.ts), [`app/api/tutor/transcribe/route.ts`](file:///C:/Users/Samadhan/arthai/app/api/tutor/transcribe/route.ts) | Permission-based 30s WAV recording + Gemini transcription works in AI Tutor only. Missing global mic, playback interruption, hands-free follow-up flow, voice-driven language switch/resume, and voice navigation. |
| 12 | Audio bookmarking & persistence | `missing` | — | No `audio_bookmarks` table, API route, or UI button exists. |
| 13 | Spatial Diagram Explorer & analysis | `partial` | [`app/(student)/explorer/[diagramId]/page.tsx`](file:///C:/Users/Samadhan/arthai/app/(student)/explorer/%5BdiagramId%5D/page.tsx), [`components/features/explorer/diagram-explorer-view.tsx`](file:///C:/Users/Samadhan/arthai/components/features/explorer/diagram-explorer-view.tsx), [`components/features/explorer/connection-arrows.tsx`](file:///C:/Users/Samadhan/arthai/components/features/explorer/connection-arrows.tsx), [`app/api/diagram/analyze/route.ts`](file:///C:/Users/Samadhan/arthai/app/api/diagram/analyze/route.ts), [`app/api/diagram/generate/route.ts`](file:///C:/Users/Samadhan/arthai/app/api/diagram/generate/route.ts) | Preserves original page image, detects components/connections/arrows/warnings, supports click-to-highlight, zoom, hide/restore box, manual Prev/Next guided narration text steps, component audio (hardcoded `"en"`), and context-transfer-by-ID to `/tutor` (`diagramId` + `componentId`). **Missing:** audio-driven automatic component/connection/pathway highlighting (synced to playback timeline) and user-selected audio language. |
| 14 | Interactive 3D models | `missing` | — | No Three.js/WebGL viewer, no 3D models, and no honest 3D limitation state in the explorer. |
| 15 | Interactive STEM Labs (`/explore`) | `missing` | — | No Ohm's Law, Logic Gates, CPU Instruction Cycle, or biological interactive labs exist. |
| 16 | Smart Practice & Assessment (quizzes) | `partial` | [`components/features/quiz/quiz-view.tsx`](file:///C:/Users/Samadhan/arthai/components/features/quiz/quiz-view.tsx), [`app/api/quiz/generate/route.ts`](file:///C:/Users/Samadhan/arthai/app/api/quiz/generate/route.ts), [`app/api/quiz/[id]/submit/route.ts`](file:///C:/Users/Samadhan/arthai/app/api/quiz/%5Bid%5D/submit/route.ts), [`components/features/dashboard/study-tracker-card.tsx`](file:///C:/Users/Samadhan/arthai/components/features/dashboard/study-tracker-card.tsx), `app/api/tracker/*` | Grounded 5-question MCQs with server-side answer key, shuffling, wrong-answer tracking, retry ("Quiz me again"), Concept Bridge / Tutor review links, and spaced-revision tracker exist. **Missing:** configurable quiz lengths, additional question types, on-demand correct-answer reveal, `simple`/`intermediate`/`advanced` difficulty (currently only `standard`/`harder`), and shared audio narration for quiz questions/explanations. |
| 17 | AI Tutor with context transfer by ID | `partial` | [`components/features/tutor/tutor-view.tsx`](file:///C:/Users/Samadhan/arthai/components/features/tutor/tutor-view.tsx), [`app/api/tutor/chat/route.ts`](file:///C:/Users/Samadhan/arthai/app/api/tutor/chat/route.ts) | Server verifies ownership for `documentId`, `diagramId`, `quizId`, and `conversationId`, separates `fromDocument` vs `generalKnowledge` with `[Page n]` citations. **Missing:** selected source passage context from Studio, live lesson/narration-segment context, and current practice question context. |
| 18 | Personal Learning Library & Quick Notes | `partial` | [`components/features/library/library-view.tsx`](file:///C:/Users/Samadhan/arthai/components/features/library/library-view.tsx), [`app/api/bundles/route.ts`](file:///C:/Users/Samadhan/arthai/app/api/bundles/route.ts), [`app/api/bundles/[id]/download/route.ts`](file:///C:/Users/Samadhan/arthai/app/api/bundles/%5Bid%5D/download/route.ts), [`lib/offline/store.ts`](file:///C:/Users/Samadhan/arthai/lib/offline/store.ts), [`components/features/library/learning-log-calendar.tsx`](file:///C:/Users/Samadhan/arthai/components/features/library/learning-log-calendar.tsx) | Library lists uploaded documents, saved bundles (`lesson`, `diagram`, `concept`, `note`), legacy videos, offline IndexedDB bundles, and monthly Learning Log calendar (IST). **Missing:** dedicated editable Quick Notes (create/rename/edit/favorite), day/week calendar views (month view only), audio bookmarks, and logging of notes/audio/diagram-exploration events in `learning_log`. |
| 19 | Concept Bridge & Concept Map | `not verified` | [`components/features/concept-bridge/concept-bridge-view.tsx`](file:///C:/Users/Samadhan/arthai/components/features/concept-bridge/concept-bridge-view.tsx), [`components/features/concept-bridge/interactive-concept-map.tsx`](file:///C:/Users/Samadhan/arthai/components/features/concept-bridge/interactive-concept-map.tsx), `app/api/concept/*` | Structured 6-part explanation, interactive node map layouts (`flow`, `tree`, `comparison`, `timeline`, `network`), and audio buttons exist. Not integrated with a shared sync dock or cross-session Concept Dependency Map in Library. |
| 20 | YouTube & Video / Lecture-to-Learning | `partial` | [`app/api/documents/link/route.ts`](file:///C:/Users/Samadhan/arthai/app/api/documents/link/route.ts), [`app/api/documents/video/route.ts`](file:///C:/Users/Samadhan/arthai/app/api/documents/video/route.ts), [`lib/video/analyze.ts`](file:///C:/Users/Samadhan/arthai/lib/video/analyze.ts), [`app/api/video/analyze/route.ts`](file:///C:/Users/Samadhan/arthai/app/api/video/analyze/route.ts) | Imports public YouTube URLs and uploaded MP4/WebM/MOV (max 50 MB, first 30 min low-res mode), outputs timestamped sections/key points with honest disclaimer. **Missing:** compact embedded player alongside notes in Studio with click-timestamp-to-seek and audio/note synchronization, and uploaded audio lecture files (`.mp3`/`.wav`). |
| 21 | Teacher Workspace & Doubt Clustering | `not verified` | [`app/(teacher)/insights/page.tsx`](file:///C:/Users/Samadhan/arthai/app/(teacher)/insights/page.tsx), [`components/features/teacher/insights-view.tsx`](file:///C:/Users/Samadhan/arthai/components/features/teacher/insights-view.tsx), `app/api/doubts/*`, `lib/doubts/*` | Opt-in consent, PII redaction, keyword/Gemini clustering, and teacher insights UI exist. Live DB/RLS not verified. |
| 22 | Guided Tours (onboarding) | `not verified` | [`components/tour/tour-provider.tsx`](file:///C:/Users/Samadhan/arthai/components/tour/tour-provider.tsx), [`components/tour/guided-tour-overlay.tsx`](file:///C:/Users/Samadhan/arthai/components/tour/guided-tour-overlay.tsx), [`lib/tour/steps.ts`](file:///C:/Users/Samadhan/arthai/lib/tour/steps.ts), `app/api/tour/route.ts` | Visual per-page walkthroughs exist with DB persistence (`tour_progress`). Not spoken/audio-synchronized. |
| 23 | Offline Study Bundles | `not verified` | [`lib/offline/store.ts`](file:///C:/Users/Samadhan/arthai/lib/offline/store.ts), [`components/features/offline/offline-view.tsx`](file:///C:/Users/Samadhan/arthai/components/features/offline/offline-view.tsx), `public/sw.js` | IndexedDB bundle storage + service worker exist. Live offline mode not tested. |
| 24 | Voice navigation across platform | `missing` | — | No command registry or voice-to-route navigation exists. |

---

## 4. Database State & Needed Changes

### Tables currently referenced in `app/` and `lib/` (15 tables)
`ai_usage`, `conversations`, `diagrams`, `document_pages`, `documents`, `doubt_clusters`, `explanations`, `learning_log`, `messages`, `profiles`, `quizzes`, `student_doubts`, `study_bundles`, `tour_progress`, `video_lessons`.

### Existing migrations in repo (`001_init.sql` missing)
- `002_stage4_grants.sql` — grants & private `documents` storage bucket policies
- `003_stage9d_doubts_grants.sql` — `student_doubts.seed_key` & `service_role` grants
- `004_ui_language.sql` — `profiles.ui_language` (`en`/`mr`/`hi`)
- `005_stage14_bucket_limit.sql` — raises `documents` bucket limit to 50 MB
- `006_stage15_video_lessons.sql` — optional `video_lessons` table
- `007_unified_upload.sql` — adds `documents.source_url` (+ commented `file_type` CHECK update)
- `008_fix_documents_and_quizzes_grants.sql` — `size_bytes >= 0` & `authenticated` SELECT on `quizzes`
- `009_learning_log.sql` — `learning_log` table (`event_type` in `('quiz', 'studied')`)
- `010_guided_tours.sql` — `tour_progress` table

*(Which of `002`–`010` are currently applied in Supabase is **not verified** — no SQL was run.)*

### Needed additive migrations (all with RLS `user_id = auth.uid()` and owner-scoped grants)
1. **Preferences (`profiles`):** Add `spoken_language` (e.g., `en`/`mr`/`hi`/`gu`/`kn`, separate from `ui_language` and `preferred_language`) and `explanation_level` (`simple`/`intermediate`/`advanced` — or map cleanly to existing `simple`/`standard`/`technical`). Optional `playback_rate` / `voice_preferences` jsonb.
2. **Workspace state (`documents` or new `learning_workspaces`):** Add nullable `last_page_number`, `last_segment_id`, `last_audio_position`, `doc_classification` (e.g. `textbook`/`notes`/`schedule`/`question_paper`/`diagram`/`video`), and `teaching_board` jsonb (or store generated lesson scripts in `narration_segments` / `explanations`).
3. **Narration segments (`narration_segments`):** Store stable IDs per lesson/explanation/diagram walkthrough: `id`, `user_id`, `document_id`, `target_type` (`lesson`/`explanation`/`message`/`diagram`/`quiz`), `target_id`, `language`, `level`, `sequence_index`, `text`, `source_page`, `diagram_component_ids`, `audio_path`, `duration_ms`, `timing_mode` (`provider`/`estimated`), `timing_spans` jsonb.
4. **Audio bookmarks (`audio_bookmarks`):** `id`, `user_id`, `document_id`, `segment_id` (nullable), `target_type`, `target_id`, `position_seconds`, `excerpt_text`, `page_number`, `diagram_component_id`, `created_at`.
5. **Quick Notes (extend `study_bundles` instead of duplicating tables):** Add `updated_at`, `is_favorite boolean default false`, `tags text[]`, and allow editable note creation (`source_id` nullable when user creates a freeform note), keeping `item_type = 'note'`.
6. **Learning history (`learning_log`):** Extend `event_type` CHECK constraint beyond `('quiz', 'studied')` to log `audio`, `diagram`, `note`, `upload`, `lab`, `tutor` events for complete daily/weekly/monthly archive timelines.
7. **Quizzes (`quizzes`):** Optional `difficulty` and `question_count` / `question_types` columns; keep server-side answer key access restricted via `service_role` only.
8. **Optional later phases:** `planner_events` (if schedule/timetable PDF extraction is implemented), `stem_lab_sessions` (if persisting lab interactions beyond `learning_log`).

---

## 5. Risks & Constraints

1. **Design-system conflict:** `docs/ARTHAI_PROJECT_CONTEXT.md` and `docs/basic idea of web site.pdf` specify a warm limestone/parchment palette, Lora/Manrope fonts, dot-matrix donut, and no sidebar — **`docs/integration-spec.md` explicitly forbids importing that aesthetic.** All new UI must reuse `app/globals.css` (`#101b36` navy, `#2f5ea8` primary, `#f4f7fb` surface, Anek typography, existing sidebar).
2. **Architecture mismatch in reference docs:** Docs describe Vite + Express + `db.json` + `msedge-tts` + Three.js, whereas this repo is Next.js 16.5.3 + React 19.3.1 + Tailwind v4 + Supabase + Gemini. Do **not** replace the stack or add `msedge-tts` blindly (verify ToS/reliability and deployment compatibility first).
3. **No real TTS timing metadata:** Gemini TTS returns audio bytes only. Unless a provider with word/sentence timestamps is added, sentence synchronization must be clearly marked as **estimated alignment** (e.g., per-sentence synthesis + actual clip durations, or proportional alignment calibrated to decoded audio duration). Never claim estimated timing is provider-generated word timing.
4. **Low TTS quota & truncation:** `AUDIO_DAILY_LIMIT = 10` in [`lib/api/quota.ts`](file:///C:/Users/Samadhan/arthai/lib/api/quota.ts) and `MAX_TTS_CHARS = 3000` in [`lib/audio/tts-text.ts`](file:///C:/Users/Samadhan/arthai/lib/audio/tts-text.ts) will block multi-segment lesson narration if left unchanged.
5. **Hardcoded diagram audio language:** [`components/features/explorer/diagram-explorer-view.tsx`](file:///C:/Users/Samadhan/arthai/components/features/explorer/diagram-explorer-view.tsx) sends `language: "en"` regardless of user preference.
6. **Language & difficulty taxonomy mismatch:** UI language supports `en/mr/hi`, AI endpoints support `en/mr/hi/gu/kn`, and difficulty uses `simple/standard/technical` in `lib/ai/schemas.ts` vs. `simple/intermediate/advanced` in `docs/integration-spec.md`.
7. **Missing `001_init.sql`:** Exact live constraints/RLS policies cannot be audited purely from the repo; inspect Supabase schema before authoring migrations `011+`.
8. **Security & privacy:** Keep `GEMINI_API_KEY` and `SUPABASE_SECRET_KEY` server-only; continue verifying ownership server-side for `documentId`, `diagramId`, `componentId`, `quizId`, and new `segmentId`/`bookmarkId` values; never trust client-supplied diagram descriptions or quiz keys.
9. **Next.js 16 conventions:** `next.config.ts` enables `cacheComponents: true` and `partialPrefetching: true`; keep new client/server boundaries compatible (read `node_modules/next/dist/docs/` before editing code).
10. **Repo clutter / duplicate spec:** `doc/integration-spec.md` duplicates `docs/integration-spec.md`, and `arthai.zip` / `arthai-frontend.zip` sit in the repo root (avoid accidentally committing or scanning them).

---

## 6. Recommended Step-by-Step Integration Plan

Following `docs/integration-spec.md` Section 11, reusing existing routes, Supabase tables, and visual tokens:

1. **Stage 1 — Baseline Verification & Schema Alignment**
   - Confirm which migrations (`002`–`010`) are applied in Supabase and verify existing core flows (login, PDF upload, Studio, Tutor, Explorer, Quiz, Library, Audio).
   - Align `spoken_language` and `explanation_level` preferences in `profiles`, `/api/profile`, and `/settings` without breaking `ui_language` or `preferred_language`.
   - Fix hardcoded `language: "en"` in [`components/features/explorer/diagram-explorer-view.tsx`](file:///C:/Users/Samadhan/arthai/components/features/explorer/diagram-explorer-view.tsx).
   - Draft additive migration(s) (`011+`) for `narration_segments`, `audio_bookmarks`, workspace position columns, Quick Notes fields on `study_bundles`, and expanded `learning_log` event types.

2. **Stage 2 — Shared Sync Engine & Floating Audio Dock (Highest Priority)**
   - Create one shared React context (`LearningSyncProvider`) inside `app/(student)/layout.tsx` holding playback state (`audioUrl`, `currentTime`, `duration`, `playbackRate`, `isPlaying`, active `segmentId`, active sentence index, `documentId`, `pageNumber`, `diagramId`, `componentId`, `micState`).
   - Implement sentence/segment narration generation endpoint extending `/api/audio/generate` (chunked per segment rather than truncating at 3000 chars, caching per segment, storing honest `timing_mode: "estimated"` or real provider durations).
   - Upgrade [`components/learning/audio-player.tsx`](file:///C:/Users/Samadhan/arthai/components/learning/audio-player.tsx) into the floating bottom-center dock using the **existing navy/blue theme**: current sentence above dotted Web Audio waveform (`AnalyserNode` or honest progress bars), played/unplayed gradient, collapsible transcript with sentence-level seek, Play/Pause, ±10s, speed selector, bookmark button, mic button, interrupt/resume.
   - Connect global mic recording (reusing `lib/audio/wav-recorder.ts` + `/api/tutor/transcribe`) with explicit permission, listening/processing/denied/unavailable states, pause-on-interrupt, context-preserving follow-up Q&A, and `audio_bookmarks` persistence.

3. **Stage 3 — Side-by-Side Document Studio & Synchronized Spatial Diagrams**
   - Redesign [`components/features/studio/document-studio-view.tsx`](file:///C:/Users/Samadhan/arthai/components/features/studio/document-studio-view.tsx) into a resizable split workspace (desktop: original PDF/page image with nav + zoom on the left ~30–40%; structured AI teaching board with definitions, formulas, examples, analogies, flashcards, prerequisites, and source refs on the right ~60–70%; responsive toggle on small screens that keeps state).
   - Wire `LearningSyncProvider` so narration progression highlights the active board sentence, focuses the matching source page/passage, and persists `last_page_number`/`last_segment_id`.
   - Connect [`components/features/explorer/diagram-explorer-view.tsx`](file:///C:/Users/Samadhan/arthai/components/features/explorer/diagram-explorer-view.tsx) walkthrough steps to `LearningSyncProvider` so audio playback automatically highlights components, connections, and pathways in `ConnectionArrows`.
   - Add an honest 3D section/placeholder state (or add a real interactive Three.js viewer only if approved as a new dependency).

4. **Stage 4 — Interactive STEM Labs (`/explore`)**
   - Add `/explore` route (and sidebar link) styled in the existing theme with real interactive state-driven simulations:
     - **Ohm's Law Circuit** (sliders/inputs for V, R updating I, P, circuit state)
     - **Logic Gates** (AND/OR/NOT/NAND/NOR/XOR toggle inputs updating outputs & truth table)
     - **CPU Instruction Cycle** (Fetch/Decode/Execute/Store stepper with real register/bus state updates)
   - Connect live lab state to AI Tutor explanations and the shared audio dock.

5. **Stage 5 — Smart Practice, Quick Notes & Connected Ecosystem**
   - Extend quiz generation/UI (`app/api/quiz/generate/route.ts`, `components/features/quiz/quiz-view.tsx`) for configurable length, difficulty levels, reveal-answer option, supportive feedback, and narration via the shared audio dock.
   - Extend `study_bundles` / Library (`/library`) to support freeform Quick Notes (create, edit, rename, favorite, search/filter) plus Audio Bookmarks tab and day/week/month Learning Log views.
   - Connect selected source passages, active segment, and current quiz question into `/api/tutor/chat` by ID.
   - Add compact video player beside extracted notes for YouTube/video lessons (click timestamp to seek).

6. **Stage 6 — Integration & Regression Testing**
   - Run full E2E acceptance checklist from `docs/integration-spec.md` §12 (upload real PDF → side-by-side workspace → narrated teaching → transcript highlight → seek/pause/resume/interrupt → follow-up Q&A → diagram narration → STEM labs → grounded quiz → bookmarks/notes persistence).
   - Verify keyboard navigation, responsive layouts, mic denied/unavailable, autoplay block, failed TTS/AI responses, RLS ownership isolation, and visual consistency with the original navy/blue design.
