# Luz do Caminho

Interface text is Brazilian Portuguese; code, comments and technical documents are English.

- `App.tsx` switches between four tabs; there is no router. To open a passage, store a navigation key in `localStorage.pending_nav_chapter` and switch to the reading tab.
- Navigation keys are `book-chapterIndex-verse`: chapter is zero-based, verse is one-based (`jo-2-16` is João 3:16). Use `services/references.ts`, never string splitting.
- `services/api.ts` and `services/verseMarks.ts` throw on failure. Screens must show the failure and never open an empty editor over content that could not be read.
- `api/chat.ts` is the only code that may use `GEMINI_API_KEY`. Nothing secret may have a `VITE_` name.
- Database changes are new files in `supabase/migrations`, safe to run twice, with row level security. `tests/migrations.test.ts` runs them on an in-process Postgres; add new personal tables to its isolation test and to `services/account.ts` (export).
- `text-primary` is too light on light backgrounds: use `text-gold dark:text-primary`. Overlays use `components/Modal.tsx`.

Checks: `npm run typecheck`, `npm test`, `npm run build`.
