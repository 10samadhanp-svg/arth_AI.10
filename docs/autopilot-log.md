# ArthAI Autopilot Log

Branch: `autopilot` (branched from `stage-N`, baseline commit `d94a790`)
Target audience: Learners 18+
Order requested: `11, 19, 16, 17, 18, 12, 20, 14, 15`

> **Already built before autopilot (not rebuilt):**
> - Stages 0–9D (Supabase auth, uploads, Concept Bridge, Diagram Explorer with arrows, AI Tutor with voice mic & TTS audio, Quiz + learning loop, AudioPlayer, Study Bundles/Library, IndexedDB offline space + `/sw.js`, anonymous doubts + Teacher Insights + teacher auth routes).
> - Demo/mock content removal (deleted `lib/demo-data.ts`, `cpu-diagram.tsx`, `explorer-view.tsx`, `studio-view.tsx`, `scripts/seed-doubts.mjs`; Teacher Insights demo toggle removed).
> - Download button visibility fix on `/library` (Saved Notes & My Uploaded Documents cards + preview panel, `arthai-offline-v2`, SW disabled in dev).
> - Settings Step 1 (`/settings`, `GET/PATCH /api/profile` with `.strict()` allow-list).
> - Settings Step 2 (`en | mr | hi` UI translations in `lib/i18n/`, cookie `arthai_ui_lang`, `004_ui_language.sql`).
> - Learning levels note: `profiles.semester` already supports semester/learning level options (`Undergraduate · Semester 1..8`, `Diploma / Other`). Stage 13 was not in the requested order so it was not modified.

---

## SQL Migrations to Run Manually (in order)

1. `supabase/migrations/004_ui_language.sql` — adds `profiles.ui_language` (`en | mr | hi`). *(Created before autopilot; not yet run by user.)*
2. `supabase/migrations/005_stage14_bucket_limit.sql` — raises private `documents` storage bucket limit to 50 MB (`52428800` bytes). *(Or set it in Supabase Dashboard → Storage → `documents` → Edit bucket.)*
3. `supabase/migrations/006_stage15_video_lessons.sql` — optional `video_lessons` table with owner-only RLS for persisting analyzed YouTube summaries. *(Page works without crashing even if not run yet.)*

*(Additional migrations added during this autopilot run will be appended here.)*

---

## Stage 11: Fix and measure

**Status:** DONE — committed on `autopilot` (`lint`, `tsc --noEmit`, `build`, and all 8 unit tests passed)
**Fixes implemented:**
- Added global cross-tab `<AuthSessionSync />` in `app/layout.tsx` listening to `supabase.auth.onAuthStateChange` (refreshes or redirects to login if signed out / account switched in another tab).
- Moved quota charging (`bumpDailyUsage`) to **after** Gemini succeeds in `POST /api/quiz/generate`, `POST /api/concept/explain`, and `POST /api/tutor/chat` (using `checkDailyQuotaAvailable` first so failed calls never burn quota).
- Added `AI_BUSY` (HTTP `503`) to `lib/api/errors.ts` and returned clear busy vs bad-output messages from `POST /api/quiz/generate`.
- Added `CLUSTER_DAILY_LIMIT = 10` quota and real `days` filtering to `POST /api/doubts/cluster`.
- Added `Cache-Control: no-store` to `/api/doubts/insights`, `/api/quiz/generate`, and `/api/tutor/chat`.
- Verified `.update(...).select("id").maybeSingle()` in `PATCH /api/profile/consent` so missing profile rows return `NOT_FOUND` instead of silently succeeding.
- Added 1-character stray Indic script tolerance (only when target-script letters >= 50) in `lib/ai/script-check.ts` with unit tests.
- Added `Server-Timing: ai;dur=...` headers on `/api/quiz/generate`, `/api/concept/explain`, and `/api/tutor/chat` so live AI durations can be measured in browser DevTools → Network.

**Manual tests required:**
- Open Teacher Insights or `/dashboard` in two tabs, sign out in Tab 2, verify Tab 1 redirects/refreshes.
- Confirm Marathi tutor replies & quiz generation work with real Gemini calls and check `Server-Timing` header timings in DevTools.
- Confirm `004_ui_language.sql` runs cleanly in Supabase SQL Editor.

**Untested:**
- Live Supabase/Gemini end-to-end timings (not measured with live network calls inside autopilot).
- Live two-user RLS verification.

---

## Stage 19: Spatial Diagram Narration with AI Tutor

**Status:** DONE — committed on `autopilot` (`8ca6ee5`; `diagram.test.mjs`, `lint`, `tsc --noEmit`, `build` passed)
**Built:**
- `docs/spatial-plan.md` documenting reused components, schema, ID-only context transfer, and demo script.
- Server-verified context transfer (`diagramId` + `selectedComponentId`) in `lib/ai/schemas.ts`, `app/api/tutor/chat/route.ts`, and `app/(student)/tutor/page.tsx` (`404` if another student's diagram ID is sent).
- Removable diagram context chip in `components/features/tutor/tutor-view.tsx`.
- Prev part / Next part buttons, Hide wrong box (+ restore), low-confidence uncertainty callout, and "Ask AI: `<component>`" link in `components/features/explorer/diagram-explorer-view.tsx`.
- No database migration required; existing saved diagrams keep working.

**Manual tests required:**
- Open a CPU diagram in `/explorer/[diagramId]`, select ALU, click Ask AI, verify context chip appears in `/tutor`, and ask about how ALU works with Control Unit.
- Confirm another user's `diagramId` returns 404.
- Test keyboard navigation and touch at 390px width.

**Untested:**
- Live Gemini answers using injected diagram component context across all 5 languages.

---

## Stage 16: Learn from quiz mistakes

**Status:** DONE — committed on `autopilot` (`topics.test.mjs`, `lint`, `tsc --noEmit`, `build` passed)
**Built:**
- `lib/learning/topics.ts` — pure weak-topic rule (`weak` if missed on latest attempt or failed with wrong answers; `learned` only on passing quiz `>= 60%` with zero wrong on that topic), `Asia/Kolkata` day helper, and 1/3/7-day spaced revision intervals.
- `tests/topics.test.mjs` — unit tests for IST midnight rollover, weak/learned rules, and 1/3/7-day intervals.
- `POST /api/diagram/generate` (`app/api/diagram/generate/route.ts` + `generateConceptDiagramFromText` in `lib/ai/gemini.ts`) — generates structured nodes/links diagram strictly from the student's uploaded document text on demand, labelled `AI-generated`.
- Updated `app/(student)/concept-bridge/page.tsx` and `components/features/concept-bridge/concept-bridge-view.tsx` to accept `?concept=&documentId=`.
- Updated `components/features/quiz/quiz-view.tsx` to show **Explain**, **Concept Bridge**, **View diagram**, and **AI diagram** buttons per weak topic, plus inline `AI-generated` diagram viewer.
- No database migration required.

**Manual tests required:**
- Submit a quiz with at least 1 wrong answer, verify Explain / Concept Bridge / View diagram / AI diagram actions work and generated diagram stays grounded in your PDF.

**Untested:**
- Live Gemini output quality for `POST /api/diagram/generate`.

---

## Stage 17: Daily tracker and revision

**Status:** DONE — committed on `autopilot` (`lint`, `tsc --noEmit`, `build` passed)
**Built:**
- `GET /api/tracker` (`app/api/tracker/route.ts`) — aggregates quizzes attempted per topic today, topics discussed in Tutor today (explicitly NOT marked learned without passing a quiz), weak/learned statuses, and 1/3/7-day due revisions using `Asia/Kolkata` time.
- `POST /api/tracker/revise` (`app/api/tracker/revise/route.ts`) — generates a short summary and 3 revision questions strictly from saved explanations/document pages (with clear offline/saved fallback).
- `<StudyTrackerCard />` (`components/features/dashboard/study-tracker-card.tsx`) mounted on `/dashboard`.
- No database migration required.

**Manual tests required:**
- Complete a quiz and verify it appears under Today's Activity (IST) on `/dashboard`.
- Confirm starting a Tutor chat alone shows under "Discussed in Tutor today" and does NOT mark a topic `learned`.
- Test clicking **Revise (3 Qs)** on a due topic.

**Untested:**
- Live IST midnight rollover in a real browser session.
- Live Gemini output quality for `POST /api/tracker/revise`.

---

## Stage 18: Tutor as study coach

**Status:** DONE — committed on `autopilot` (`coach.test.mjs`, `lint`, `tsc --noEmit`, `build` passed)
**Built:**
- `lib/learning/coach.ts` — fixed allow-list of 5 actions (`open_diagram`, `concept_bridge`, `quiz`, `audio`, `revise`). Only suggests actions backed by owned, available records (never suggests `open_diagram` without an owned `diagramId`).
- `tests/coach.test.mjs` — unit tests for priority order, allow-list, and unavailable-action guards.
- `app/api/tutor/chat/route.ts` — computes at most one `suggestedAction` from the student's owned diagrams and quiz history.
- `components/features/tutor/tutor-view.tsx` — renders the optional click-only **Suggested next step** button below tutor answers (never auto-executes).
- No database migration required.

**Manual tests required:**
- Ask the Tutor a question when you have a weak/due topic or saved diagram, confirm one matching button appears, and confirm clicking it opens the right view/modal.

**Untested:**
- Live end-to-end coach button suggestions with real Supabase quiz + diagram records.

---

## Stage 12: Faster feel

**Status:** DONE — committed on `autopilot` (`lint`, `tsc --noEmit`, `build` passed)
**Built:**
- Parallelized `documents`, `document_pages`, `profiles.share_doubts`, and `quizzes` reads in `POST /api/tutor/chat` via `Promise.all` (removed 3–4 sequential DB round trips and removed duplicate `profiles`/`quizzes` reads).
- Added `Server-Timing: db;dur=..., ai;dur=..., total;dur=...` header on `POST /api/tutor/chat` so live production timings can be inspected directly in DevTools.
- Added live multi-step waiting progress status inside `components/features/tutor/tutor-view.tsx` (`Selecting relevant pages...` → `Generating answer and checking citations...` → `Checking language script...`).
- **Decision recorded:** Full token-by-token streaming of structured JSON tutor replies was intentionally skipped because server-side Zod validation + Devanagari/Gujarati/Kannada script checks must verify the entire reply (and retry once on mismatch) before showing it to the student.

**Untested:**
- Live before/after millisecond timings from a running production server with real Supabase/Gemini calls (use `Server-Timing` header in DevTools → Network).

---

## Stage 20: Modern interface (diagram-lab tokens & Anek fonts)

**Status:** DONE — committed on `autopilot` (`lint`, `tsc --noEmit`, `build` passed)
**Built:**
- Updated `app/layout.tsx` to load unified multilingual fonts via `next/font/google`: `Anek_Latin`, `Anek_Devanagari`, `Anek_Gujarati`, `Anek_Kannada` (plus `Source_Code_Pro` for mono).
- Updated `app/globals.css` with Stage 20 diagram-lab tokens (`#101b36` ink navy, `#2f5ea8` ArthAI blue, `#19b5cc` signal cyan, `#e9a23b` amber accent with accessible dark `#9a5b07` warning text, `#f4f7fb` paper, `#ffffff` white).
- Preserved `prefers-reduced-motion` safeguards.
- **Scope decision:** Applied via shared global tokens & fonts (zero layout/logic breakage across all student & teacher pages). Individual screen-by-screen structural restyling (e.g. moving dashboard layout around) was skipped for safety during autopilot.

**Manual tests required:**
- Visually inspect every page at `390px`, `768px`, and desktop widths; verify Marathi/Hindi Devanagari glyphs look crisp and are not clipped, and verify color contrast.

**Untested:**
- Visual screenshot / contrast audit at `390px`, `768px`, and desktop.

---

## Stage 14: Larger documents (50 MB, up to 100 pages)

**Status:** DONE — committed on `autopilot` (`i18n.test.mjs`, `lint`, `tsc --noEmit`, `build` passed)
**Built:**
- Raised `MAX_FILE_SIZE_BYTES` to `50 MB` and `MAX_PDF_PAGES` to `100` in `lib/documents/file-signature.ts` (shared by browser validation, `POST /api/documents`, and `POST /api/documents/[id]/process`).
- Updated `lib/documents/process-client.ts` to save pages in **batches of 10** during both upload and retry, skipping already-saved `page_number` rows on retry/resume.
- Fixed `app/api/documents/[id]/process/route.ts` to count ALL saved `document_pages` rows so batch saving stores the true total `page_count`.
- Updated UI copy in `lib/i18n/{en,mr,hi}.ts`.
- Added `supabase/migrations/005_stage14_bucket_limit.sql` (not run automatically).

**Manual tests required:**
- Run `005_stage14_bucket_limit.sql` in Supabase SQL Editor (or set bucket limit to 50 MB in Storage UI).
- Test uploading a 40 MB PDF (should succeed), a 55 MB file (should reject clearly), and retrying a partially processed PDF (should skip already saved pages).

**Untested:**
- Live upload of a 40 MB / 80-page PDF against Supabase Storage.

---

## Stage 15: Video learning (15A complete, 15B deferred)

**Status:** 15A DONE — committed on `autopilot` (all 11 unit tests, `lint`, `tsc --noEmit`, `build` passed; `40/40` routes)
**Built (Stage 15A):**
- `lib/video/youtube.ts` — strict URL parser accepting only public single-video YouTube URLs (`watch?v=`, `youtu.be/`, `shorts/`, `embed/`) and converting `MM:SS`/`HH:MM:SS` to seconds.
- `tests/youtube.test.mjs` — unit tests for valid and rejected URLs and timestamp conversion.
- `POST/GET /api/video/analyze` (`app/api/video/analyze/route.ts`) — enforces login, validates URL, checks `VIDEO_DAILY_LIMIT = 5` before Gemini and bumps only on success, sends `fileData: { fileUri, mimeType: "video/*" }`, returns clear errors for private/unavailable links, includes `"points may be missed"` disclaimer, and gracefully handles missing `video_lessons` table.
- `/video` page (`app/(student)/video/page.tsx` + `components/features/video/video-view.tsx`), protected in `proxy.ts`, linked from `/dashboard`.
- Added `supabase/migrations/006_stage15_video_lessons.sql` (not run automatically).
- **Stage 15B (50 MB video file upload):** Intentionally deferred because the manual specifies *"15B (only after 15A passes)"* and live YouTube testing requires user verification with real Gemini calls.

**Manual tests required:**
- Run `006_stage15_video_lessons.sql` in Supabase SQL Editor.
- Paste a public Computer Engineering YouTube lecture on `/video` and check that timestamp links jump to the right spot.
- Paste a private/invalid link and verify a clear error appears.

**Untested:**
- Live Gemini YouTube video analysis response & accuracy (requires network/API call from the running app).
- Stage 15B file upload via Gemini Files API (not yet built by design).

---

## Final Autopilot Check Summary
- Branch: `autopilot` (NOT pushed, NOT deployed; `.env.local` untouched & ignored)
- Migrations: old migrations untouched; RLS kept enabled on all tables; new SQL files added cleanly (`004`, `005`, `006`).
- All 11 unit tests passed (`youtube`, `script-check`, `quiz`, `i18n`, `diagram`, `bundles`, `doubts`, `retrieval`, `tts-text`, `topics`, `coach`).
- `npm.cmd run lint`: **0 errors**
- `npx.cmd tsc --noEmit`: **0 errors**
- `npm.cmd run build`: **0 errors** (`40/40` routes)
- Failed / stashed stages: **None**
