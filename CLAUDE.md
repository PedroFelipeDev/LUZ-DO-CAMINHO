# Luz do Caminho

Interface text is Brazilian Portuguese; code, comments and technical documents are English.

- `App.tsx` switches between four tabs; there is no router. To open a passage, store a navigation key in `localStorage.pending_nav_chapter` and switch to the reading tab.
- Navigation keys are `book-chapterIndex-verse`: chapter is zero-based, verse is one-based (`jo-2-16` is João 3:16). Use `services/references.ts`, never string splitting.
- `services/api.ts` and `services/verseMarks.ts` throw on failure. Screens must show the failure and never open an empty editor over content that could not be read.
- `api/chat.ts` is the only code that may use `GEMINI_API_KEY`. Nothing secret may have a `VITE_` name.
- Database changes are new files in `supabase/migrations`, safe to run twice, with row level security. `tests/migrations.test.ts` runs them on an in-process Postgres; add new personal tables to its isolation test, to `services/account.ts` (export) and to the storage limits. New tables start closed: grant what the app needs.
- When the privacy notice changes in substance, change `PRIVACY_VERSION` in `services/consent.ts`; see `docs/PRIVACY_OPERATIONS.md`.
- `text-primary` is too light on light backgrounds: use `text-gold dark:text-primary`. Overlays use `components/Modal.tsx`.
- Icons: every Material Symbols name used must be in `icon_names` in `index.html`, in alphabetical order; `tests/icons.test.ts` checks it.
- `ReadingView` keeps the current verse in place with a resize observer. Do not animate the size of verse text.
- The Bible text is the Biblica Open Nova Bíblia Viva (CC BY-SA 4.0). Do not add the NVI: copies on GitHub carry no permission. Never edit its words, keep its credit, and use a new folder in `public/bible` when replacing it, because browsers cache it.

Checks: `npm run typecheck`, `npm test`, `npm run build`.
