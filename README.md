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

The text is the **Bíblia Livre (BLIVRE)**, Textus Receptus edition, version 2018.2.0, © Diego Santos, Mario Sérgio and Marco Teles, under [Creative Commons Attribution 3.0 Brazil](https://creativecommons.org/licenses/by/3.0/br/). Credit is required: the app gives it in Help and in copied text. The repository licence does not cover the text.

It is stored per book in `public/bible/blivre`, with an index in `services/bibleIndex.json`. To update it, download `bliv-tr_vpl.zip` from the [project's releases](https://github.com/blivre/BibliaLivre/releases/tag/2018.2.0) and run `node scripts/import-bible.mjs bliv-tr_vpl.txt`. For another translation, use a new folder name, so browsers do not mix cached files, and change the credits.
