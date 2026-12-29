# ArthAI — Stage 10 Integration, Security & Testing Audit

Date: 2026-12-29  
Scope: Read-only audit across Stages 0–9D + teacher auth routes. **No app code was edited during this audit.**

---

## Summary of Automated Checks Run

| Check | Status | Notes |
| --- | --- | --- |
| `node tests/quiz.test.mjs` | **Pass** | `QUIZ_TESTS_PASSED` |
| `node tests/script-check.test.mjs` | **Pass** | `SCRIPT_CHECK_TESTS_PASSED` |
| `node tests/tts-text.test.mjs` | **Pass** | `TTS_TEXT_TESTS_PASSED` |
| `node tests/retrieval.test.mjs` | **Pass** | `RETRIEVAL_TESTS_PASSED` |
| `node tests/diagram.test.mjs` | **Pass** | `DIAGRAM_TESTS_PASSED` |
| `node tests/bundles.test.mjs` | **Pass** | `BUNDLES_TESTS_PASSED` |
| `node tests/doubts.test.mjs` | **Pass** | `DOUBTS_TESTS_PASSED` |
| `npm.cmd audit --omit=dev` | **Pass** | `0` vulnerabilities (`info:0 low:0 moderate:0 high:0 critical:0`) |
| `npm.cmd audit` (incl. devDeps) | **Pass** | `0` vulnerabilities |
| Client bundle secret scan (`.next/static/**/*`) | **Pass** | `0` real secrets or `createAdminClient` references (`sb_secret_` match is `@supabase/supabase-js`'s built-in prefix-check helper: `a.startsWith("sb_publishable_")\|\|a.startsWith("sb_secret_")`) |
| Client component scan (`components/**`) | **Pass** | `0` imports of `server-only`, `lib/supabase/admin`, `GEMINI_API_KEY`, or `SUPABASE_SECRET_KEY` |
| Supabase `auth.users` vs `profiles` count | **Pass** | `total_auth_users = 4`, `total_profiles = 4`, `users_without_profile = 0`, `teachers = 1`, `approved_teachers = 1` |
| Supabase `student_doubts` / `doubt_clusters` count | **Info** | `demo_doubts = 0`, `real_doubts = 0`, `demo_clusters = 0`, `real_clusters = 0` (`scripts/seed-doubts.mjs` not run yet) |

---

## Findings Ranked by Severity

### Critical
*None found in automated/static audit.*

*(Reminder: earlier in project history, a `SUPABASE_SECRET_KEY` was pasted in chat — verify you have rotated it in Supabase Dashboard → Project Settings → API Keys.)*

### High

1. **Teacher Insights & protected pages show stale content when login changes in another tab**
   - **Where:** `components/features/teacher/insights-view.tsx`, `components/features/tutor/tutor-view.tsx`, `components/features/library/library-view.tsx`, `components/features/dashboard/dashboard-view.tsx`.
   - **Evidence:** Zero files in `app/` or `components/` subscribe to `supabase.auth.onAuthStateChange` or `visibilitychange`.
   - **Impact:** If User A signs out (or User B signs in) in Tab 2, Tab 1 continues displaying User A's cached React state (including teacher insights) until manually refreshed.
   - **Proposed fix (Group A):** Add a small client `<AuthSessionSync />` listener inside `app/layout.tsx` (or `AppShell` + `InsightsView`) that calls `router.refresh()` / clears view state on `SIGNED_OUT` or user-ID change across tabs, and add `Cache-Control: no-store` on sensitive API responses like `/api/doubts/insights` and `/api/bundles`.

2. **Database migrations `001_init.sql` and `002_quiz_results.sql` are missing from the repo (RLS & policies cannot be fully audited from source)**
   - **Where:** `supabase/migrations/` contains only `002_stage4_grants.sql` and `003_stage9d_doubts_grants.sql`.
   - **Impact:** RLS policies on `profiles` (especially blocking users from self-updating `role` or `teacher_approved`), `documents`, `document_pages`, `diagrams`, `explanations`, `conversations`, `messages`, `quizzes`, `study_bundles`, `student_doubts`, `doubt_clusters`, and `ai_usage` could **not** be verified from source control.
   - **Proposed fix (Group B):** Document/export an exact RLS verification SQL check (read-only query in Supabase SQL Editor) so you can confirm RLS is enabled on every table and `profiles` prevents self-updates to `role` / `teacher_approved`.

### Medium

3. **`POST /api/quiz/generate` charges quota before Gemini succeeds and returns generic errors** *(Known issue: quiz generation failing with a general error)*
   - **Where:** `app/api/quiz/generate/route.ts` and `lib/ai/gemini.ts` (`generateQuizWithGemini`).
   - **Evidence:**
     - `bumpDailyUsage(...)` runs **before** calling Gemini — failed generations still consume 1 of the 10 daily quiz slots.
     - Unlike `POST /api/audio/generate` (which checks quota first, generates, uploads, and increments only on success) and `analyzeDiagramWithGemini` (which falls back on `503`/timeout), `generateQuizWithGemini` has no `503` fallback and collapses parse errors, schema failures, duplicate options, and `503` busy responses into a generic error message.
   - **Proposed fix (Group C):** Check quota before Gemini with `checkDailyQuotaAvailable()` and increment only after saving the quiz; log `{ status, message }` (never keys) on error; return distinct `AI_BUSY` (`503`) vs `AI_BAD_OUTPUT` (`502`) messages; optionally fall back once to `GEMINI_VISION_MODEL` on `503`/timeout.

4. **`POST /api/doubts/cluster` has no daily quota or rate limit, and ignores its `days` parameter**
   - **Where:** `app/api/doubts/cluster/route.ts`.
   - **Evidence:** Calls `clusterDoubtsWithGemini()` without `checkDailyQuotaAvailable`/`bumpDailyUsage`. Also parses `days` with Zod (`1..90`) but loads all rows without filtering.
   - **Proposed fix (Group D):** Add a daily limit (e.g., `CLUSTER_DAILY_LIMIT = 10` per teacher via `bumpDailyUsage`) and apply `days` filter only if `created_at` exists (or remove unused `days` input).

5. **`POST /api/concept/explain` and `POST /api/tutor/chat` charge quota before Gemini succeeds**
   - **Where:** `app/api/concept/explain/route.ts`, `app/api/tutor/chat/route.ts`.
   - **Evidence:** Both call `bumpDailyUsage()` before the AI call. Failed generations (e.g. `503`, script check rejection) still consume daily quota.
   - **Proposed fix (Group C):** Use `checkDailyQuotaAvailable()` before calling Gemini and `bumpDailyUsage()` only after Gemini returns a valid answer.

6. **AI Tutor Marathi script check can reject valid replies due to 1 stray Indic char or slow retry model** *(Known issue: AI Tutor rejecting Marathi replies)*
   - **Where:** `lib/ai/script-check.ts` and `lib/ai/gemini.ts` (`generateTutorAnswer`).
   - **Evidence:**
     - `checkTextMatchesScript()` rejects the entire reply if `wrongScriptCount > 0` (even **1** stray non-Devanagari character in a 500-char Marathi reply).
     - Retry switches to `GEMINI_VISION_MODEL`, which has previously been slow (> 1 min) or returned `503` under load.
     - Note: the combined 40% threshold + bracket/`[Page n]` stripping fixes from earlier already pass `tests/script-check.test.mjs`.
   - **Proposed fix (Group C):** Allow a tiny tolerance (e.g. ignore `<= 1` wrong-script char when total target-script letters `>= 50`, or log exact `wrongScriptCount` & `ratio` server-side so rejections are diagnosable) and return a clear message explaining whether the model was busy (`503`) vs wrong script.

7. **`PATCH /api/profile/consent` silently succeeds when a user has no `profiles` row** *(Known issue: accounts existing without a `profiles` row)*
   - **Where:** `app/api/profile/consent/route.ts`.
   - **Evidence:** Currently `users_without_profile = 0` in your live Supabase DB, **but** `PATCH /api/profile/consent` runs `.update({ share_doubts })` with no `.select("id")` check. If an account ever lacked a `profiles` row, it would update `0` rows and still return `{ shareDoubts: true }`.
   - **Proposed fix (Group B):** Check the returned row from `.update(...).select("id").maybeSingle()`; if missing, return a clear error (or safely upsert `{ id: user.id, role: "student", share_doubts: body.shareDoubts }` — **never** touching `teacher_approved`!).

8. **Quiz generation (`POST /api/quiz/generate`) does not verify the generated quiz is actually in the requested script**
   - **Where:** `lib/ai/gemini.ts` (`generateQuizWithGemini`).
   - **Impact:** Unlike Concept Bridge and AI Tutor, if Gemini ignores the Marathi/Hindi/Gujarati/Kannada prompt rule and replies in English/Romanized text, the quiz is saved as-is.
   - **Proposed fix (Group C):** Run a light combined script check (minimum `40%`, ignoring brackets, numbers, `[Page n]`) with one retry before saving.

### Low

9. **`GET /api/doubts/insights` parses `dataset` query param without Zod**
   - **Where:** `app/api/doubts/insights/route.ts`.
   - **Evidence:** Uses raw `url.searchParams.get("dataset")` instead of `z.enum(["real", "demo"]).optional()`.
   - **Proposed fix (Group D):** Validate `dataset` with Zod (`400 VALIDATION` on unknown values).

10. **AI Tutor composer row & Diagram Explorer controls on `390px` mobile screens**
    - **Where:** `components/features/tutor/tutor-view.tsx`, `components/features/explorer/diagram-explorer-view.tsx`.
    - **Impact:** At `390px`, the textarea + Mic button + Send button in Tutor sit on one horizontal row and may feel cramped; `w-56` search inputs in Explorer/Library wrap correctly with `flex-wrap` but haven't been visually tested at `390px`.
    - **Proposed fix (Group E):** Visually verify at `390px` and make the Tutor composer stack buttons neatly if needed (`flex-col sm:flex-row`).

11. **Demo data still present on several student screens (labelled "Demo data")**
    - **Where:** `dashboard-view.tsx` (CPU hero sample), `studio-view.tsx` (`/studio` sample), `explorer-view.tsx` (`/explorer` sample), `concept-bridge-view.tsx` (initial `INITIAL_DEMO` before submit).
    - **Status:** All are visibly badged **`Demo data`**. `/library` and Dashboard Continue Learning now use real data.

12. **`POST /api/documents` and `POST /api/documents/[id]/process` have no general per-user rate limit on metadata creation**
    - **Where:** `app/api/documents/route.ts`.
    - **Evidence:** `process` enforces `VISION_PAGES_DAILY_LIMIT = 20`, 15 MB limit, and real file-signature checks (`detectFileSignature`), and deletes invalid files. `POST /api/documents` enforces `15 MB` and allowed types, but has no daily upload count cap.

13. **Minor UX: Teacher Insights hides the "Real / Demo data" switch when both DB tables are empty**
    - **Where:** `components/features/teacher/insights-view.tsx`.
    - **Evidence:** When `demo_doubts = 0` and `real_doubts = 0`, the page shows `"Live student data"` with `0` clusters and hides the toggle.

---

## API Route Security Matrix (All 17 Routes)

| Route | Auth Check | Input Validation | Quota / Rate Limit | Notes |
| --- | --- | --- | --- | --- |
| `POST /api/documents` | `requireUser` | Zod | 15 MB + type | No daily upload count limit |
| `GET /api/documents` | `requireUser` | — | — | Owner-scoped |
| `GET / DELETE /api/documents/[id]` | `requireUser` | Zod UUID | — | Owner-scoped, deletes files |
| `POST /api/documents/[id]/process` | `requireUser` | Zod | 20 vision pages/day | Real file-signature check |
| `POST /api/concept/explain` | `requireUser` | Zod | 40/day | Quota charged before AI call |
| `POST /api/diagram/analyze` | `requireUser` | Zod | 10/day | 45s timeout + fallback |
| `POST /api/tutor/chat` | `requireUser` | Zod | 40/day | Quota charged before AI call; consent enforced server-side |
| `POST /api/tutor/transcribe` | `requireUser` | Zod + WAV signature | 40/day | 3 MB limit |
| `POST /api/audio/generate` | `requireUser` | Zod | 10/day (success only) | Cache-first; `v1beta` TTS |
| `POST /api/quiz/generate` | `requireUser` | Zod | 10/day | Quota charged before AI call; no answer key returned |
| `POST /api/quiz/[id]/submit` | `requireUser` | Zod | — | Owner-scoped, server-scored |
| `GET / POST /api/bundles` | `requireUser` | Zod | — | Storage paths only; no duplicates |
| `DELETE /api/bundles/[id]` | `requireUser` | Zod UUID | — | Deletes bundle row only |
| `GET /api/bundles/[id]/download` | `requireUser` | Zod UUID | — | No quiz answer keys |
| `GET / PATCH /api/profile/consent` | `requireUser` | Zod | — | Default `false`; `.update` doesn't check 0 rows |
| `POST /api/doubts` | `requireUser` + `share_doubts` | Zod | — | `403` when consent off; PII redacted |
| `POST /api/doubts/cluster` | `requireApprovedTeacher` | Zod | **None** | `days` param unused |
| `GET /api/doubts/insights` | `requireApprovedTeacher` | **No Zod** (`dataset`) | — | k≥3 real filter; no names/IDs/exact questions |

---

## Quiz Answer-Key Leakage Check
- `POST /api/quiz/generate` returns only `{ quizId, questions: [{ id, text, options }] }` (verified by `tests/quiz.test.mjs`).
- `app/(student)/quiz/[quizId]/page.tsx` passes only `toPublicQuizQuestions()` to `<QuizView>`.
- `GET /api/bundles/[id]/download` passes practice quizzes strictly through `toPublicQuizQuestions()`.
- `POST /api/bundles` cannot save quizzes as bundles.

---

## Not Tested Yet (Requires Manual Verification)
- Live Supabase RLS enforcement using two distinct student accounts (`Student B` attempting to read/modify `Student A`'s documents, diagrams, explanations, messages, quizzes, bundles, and audio).
- Confirming Supabase `profiles` RLS blocks browser users from updating their own `role` or `teacher_approved`.
- Visual inspection of every page at **`390px`** viewport width and keyboard-only Tab/Enter/Focus walkthrough.
- WCAG contrast check across all muted/warning/error badge combinations.
- Full offline reload with DevTools **Network → Offline** and `Service Worker` cache inspection on `npm run start`.
- Live end-to-end tests of: Teacher registration → waiting for approval → admin approval → `/teacher/insights` with seeded demo data (`node scripts/seed-doubts.mjs`) → cross-tab account switch.
- Listening by ear to English & Marathi TTS audio in `/tutor` and `/concept-bridge`.

---

## Proposed Fix Groups (Waiting for Your Approval)
- **Group A (High — Auth sync & no-store headers):** Add cross-tab `onAuthStateChange` refresh/state clearing (fixes teacher page showing stale content after login changes in another tab) and `Cache-Control: no-store` on sensitive API routes.
- **Group B (High/Medium — Profiles & RLS verification):** Fix `PATCH /api/profile/consent` for missing profile rows, provide a read-only Supabase RLS verification query for `001_init.sql` tables (including `profiles` self-approval protection).
- **Group C (Medium — Quota & AI error handling):** Move quota increment to **after** success for Quiz, Concept Bridge, and Tutor; add distinct error messages + `503` fallback for Quiz; add light error logging & tolerance in Marathi script check.
- **Group D (Medium/Low — Doubts APIs & demo switch):** Add daily quota to `POST /api/doubts/cluster`, Zod-validate `dataset` in `GET /api/doubts/insights`, and always show the **Real / Demo data** toggle on `/teacher/insights`.
- **Group E (Low — 390px mobile layout polish):** Check and tidy Tutor composer responsiveness at `390px`.
