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
4. In Supabase, Authentication, Emails, set an SMTP sender (the built-in one only reaches the project's team) and paste the files of `supabase/templates`: `recovery` in Reset password, `confirmation` in Confirm sign up, `email_change` in Change email address. Turn off link tracking in the e-mail service. The templates load `public/email-icon.png` from the live site.
5. The content policy in `vercel.json` names this project's Supabase address. Change it there (twice) for another project or a custom domain.
6. AI limits (per minute, per day, whole app) are constants in `consume_ai_request()`; change them with a new migration.

Privacy duties, incident plan and how to change the notice: [docs/PRIVACY_OPERATIONS.md](docs/PRIVACY_OPERATIONS.md).

## Bible text

The text is the **Biblica® Open Nova Bíblia Viva™**, © 2007, 2010 Biblica, Inc., under [Creative Commons Attribution-ShareAlike 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Credit is required: the app gives it after each chapter, in Help and in copied text. The words must not be changed under this title. The repository licence does not cover the text.

It is stored per book in `public/bible/nbv`, with an index in `services/bibleIndex.json`. To update it, download `poronbv_vpl.zip` from [eBible.org](https://ebible.org/poronbv/) and run `node scripts/import-bible.mjs poronbv_vpl.txt`. For another translation, use a new folder name, so browsers do not mix cached files, and change the credits.

A version that reads the NVI from the YouVersion Platform, under Biblica's licence, is in commit `585fdf9`. It was set aside because YouVersion refused the key after a burst of requests, and its limit is not published.
