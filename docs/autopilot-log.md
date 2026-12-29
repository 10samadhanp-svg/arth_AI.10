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
