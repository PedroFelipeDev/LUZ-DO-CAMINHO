# Luz do Caminho

A Portuguese Bible reader with highlights, notes, a personal journal and an AI assistant for questions about the Scriptures.

React 19, TypeScript, Vite, Tailwind CSS, Supabase (accounts, database, photo storage), and one Vercel Function that calls Google Gemini.

## Run locally

Requires Node.js 22 or later.

1. `npm ci`
2. Copy `.env.example` to `.env.local` and fill it in.
3. Apply every file in `supabase/migrations` to the Supabase project, in name order. They can be run again safely.
4. `npm run dev` and open http://localhost:3000. The dev server also serves `/api/chat`.

Reading works without an account. Notes, highlights, saved items and the chat require one.

| Command | Purpose |
| --- | --- |
| `npm run typecheck` | Type check |
| `npm test` | Unit, interface and database tests; no external service is used |
| `npm run build` | Production build in `dist/` |

## Deploy (Vercel)

1. Back up the database, then apply the migrations **before** publishing the code that needs them.
2. Set the variables from `.env.example` in Vercel. `GEMINI_API_KEY` is server-only: never give it the `VITE_` prefix, which would publish it to every visitor.
3. In Supabase, Authentication, URL Configuration, add the site address to the redirect URLs. Password recovery links depend on it.
4. If Supabase uses a custom domain, add it to the content policy in `vercel.json`.

## Bible text

The text is stored per book in `public/bible`, with an index in `services/bibleIndex.json`. To replace it, run `node scripts/split-bible.mjs full-bible.json`.

**The source and licence of the current text are not documented.** The wording matches the NVI translation, which is protected by copyright. Confirm permission or replace the text before promoting the app. The repository licence does not cover it.
