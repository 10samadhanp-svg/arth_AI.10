<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## ArthAI Project Rules

- **Stack:** Next.js App Router + TypeScript strict mode + Tailwind CSS v4.
- **Backend & database:** Supabase (Auth, PostgreSQL with Row Level Security, and private Storage).
- **AI integration:** Call Gemini only from server route handlers (`app/api/.../route.ts`), never from browser components.
- **Visual source of truth:** `design/` is the visual source of truth and is **reference only**. Never import files from `design/` into app code, and keep it excluded from TypeScript, ESLint, and Tailwind scanning.
- **Technical source of truth:** Follow `doc/ARTHAI — Beginner's Step-by-Step Development Manual.md` (referred to as `docs/manual.md` in stage prompts) for design tokens, database schema, and API contracts.
- **Timeline:** The deadline is now **3 days**. Ignore the 7-day timeline in Section I of the manual.
- **Secrets safety:** Never put secrets or API keys in browser code or `NEXT_PUBLIC_` environment variables. Keep `.env.local` out of Git; only `.env.example` (empty names) is committed.
- **Dependencies:** Do not add any new dependency without a clear reason.
- **Honest verification:** Never claim something works without actually testing it. Report what was tested and what could not be tested.
- **Communication:** Explain changes in simple, beginner-friendly language.
