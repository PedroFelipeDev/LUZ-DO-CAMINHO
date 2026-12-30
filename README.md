# Luz do Caminho

A Portuguese Bible reader with highlights, notes, a personal journal and an AI assistant for questions about the Scriptures.

React 19, TypeScript, Vite, Tailwind CSS, Supabase (accounts, database, photo storage), and two Vercel Functions: one calls Google Gemini, the other fetches the Bible text.

## Run locally

Requires Node.js 22 or later.

1. `npm ci`
2. Copy `.env.example` to `.env.local` and fill it in.
3. Apply every file in `supabase/migrations` to the Supabase project, in name order. They can be run again safely.
4. `npm run dev` and open http://localhost:3000. The dev server also serves `/api/chat` and `/api/bible`.

Reading works without an account. Notes, highlights, saved items and the chat require one.

| Command | Purpose |
| --- | --- |
| `npm run typecheck` | Type check |
| `npm test` | Unit, interface and database tests; no external service is used |
| `npm run build` | Production build in `dist/` |

## Deploy (Vercel)

1. Back up the database, then apply the migrations **before** publishing the code that needs them.
2. Set the variables from `.env.example` in Vercel. `GEMINI_API_KEY` and `YOUVERSION_APP_KEY` are server-only: never give them the `VITE_` prefix, which would publish them to every visitor.
3. In Supabase, Authentication, URL Configuration, add the site address to the redirect URLs. Password recovery links depend on it.
4. If Supabase uses a custom domain, add it to the content policy in `vercel.json`.

## Bible text

The text is the **Nova Versão Internacional (NVI)**, 2011 edition, © Biblica, Inc. It is not in this repository, and the repository licence does not cover it. `api/bible.ts` fetches one chapter at a time from the [YouVersion Platform](https://developers.youversion.com) with an app key whose owner accepted Biblica's licence. That licence sets rules the code follows:

- No stored copy: responses are cached only as long as YouVersion's headers allow, and saved passages keep the reference without the text.
- At most two chapters on screen, with the publisher's titles and footnotes.
- The copyright notice and a link to Biblica after every chapter.
- Free access, with no advertising, subscription, sponsorship or access in exchange for donations.
- The text is never sent to the AI assistant.

YouVersion limits requests per key and refuses all of them once an unpublished limit is passed (over 20 minutes in one case). `services/bibleIndex.json` holds only the number of verses in each chapter; it belongs to edition 4360 and must be rebuilt for another edition.
