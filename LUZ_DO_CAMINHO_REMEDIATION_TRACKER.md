# Luz do Caminho - Remediation Tracker

Date: 2026-12-28. Branch: `fix/audit-remediation`, from `main` at `04dfe8a`. Approved scope: all 32 findings.

| Status | Count | Meaning here |
|---|---|---|
| VALIDATED | 24 | Corrected, with evidence from tests or a browser |
| FIXED | 8 | Corrected and tested locally; part of the proof needs a real service or the owner |
| BLOCKED | 0 | Needs a decision from the owner |

All evidence comes from isolated environments with synthetic data. "Migration 0002" means `supabase/migrations/20261228000200_*.sql`, and so on.

## LDC-001 - Gemini API key is shipped to every visitor

- **Severity:** CRITICAL
- **Status:** FIXED
- **Files:** `api/chat.ts`, `api/_lib/prompt.ts`, `services/chatService.ts`, migration 0002
- **Solution:** Gemini is called only by a server function that checks the session, limits input size and enforces 50 questions a day per user in the database.
- **Tests and results:** 13 endpoint tests; quota tests on Postgres (50 accepted, then refused; closed to visitors). A build made with sentinel key values contained none of them.
- **Remaining limitations:** Not run against real Gemini or on Vercel. The old key must be rotated by the owner.

## LDC-002 - Saving AI replies deletes or overwrites earlier saved replies

- **Severity:** HIGH
- **Status:** VALIDATED
- **Files:** `services/api.ts`, `components/ChatView.tsx`, `components/JournalView.tsx`, migration 0003
- **Solution:** Each saved reply is its own row in `saved_replies`.
- **Tests and results:** `api.test.ts`; browser: three saves produced three rows.
- **Remaining limitations:** Replies overwritten before the fix cannot be recovered. Replies show Markdown marks as plain text, as before.

## LDC-003 - A failed note read leads to the existing note being overwritten

- **Severity:** HIGH
- **Status:** VALIDATED
- **Files:** `services/api.ts`, `components/ReadingView.tsx`
- **Solution:** A failed read stops with a message; the editor never opens over an unread note.
- **Tests and results:** `api.test.ts`, `screens.test.tsx` with injected failure.
- **Remaining limitations:** None known.

## LDC-004 - Verse notes and highlights stay on the device and leak between accounts

- **Severity:** HIGH
- **Status:** VALIDATED
- **Files:** `services/verseMarks.ts`, `components/LocalMarksBanner.tsx`, migration 0003
- **Solution:** Verse notes and highlights belong to the account. Older browser-only data is offered to the reader, who claims or deletes it.
- **Tests and results:** Isolation tests on Postgres; browser: account B saw nothing of account A, and old local data was claimed.
- **Remaining limitations:** On a shared browser, old local data is offered to whoever signs in first, because its owner was never recorded.

## LDC-005 - Chat history loads the oldest 50 messages, not the latest

- **Severity:** HIGH
- **Status:** VALIDATED
- **Files:** `services/api.ts`, `components/ChatView.tsx`, migration 0003
- **Solution:** Loads the latest 50 messages of the current conversation; each conversation has an identifier.
- **Tests and results:** `api.test.ts`; browser: order and separation of two conversations.
- **Remaining limitations:** Messages saved before this change form one conversation.

## LDC-006 - Selecting a verse can open the wrong chapter

- **Severity:** HIGH
- **Status:** VALIDATED
- **Files:** `components/ReadingView.tsx`, `services/references.ts`
- **Solution:** Positioning happens before paint against the real verse element.
- **Tests and results:** Browser: Psalm 23:1, Psalm 119:104, John 3:15, Revelation 22:20 and Malachi 4:2 all opened in view.
- **Remaining limitations:** None known.

## LDC-007 - There is no password recovery

- **Severity:** HIGH
- **Status:** FIXED
- **Files:** `components/AuthView.tsx`, `components/NewPasswordView.tsx`, `services/supabase.ts`, `App.tsx`
- **Solution:** "Forgot my password" request, new-password screen, and a message for expired links.
- **Tests and results:** 2 interface tests; browser with a synthetic recovery link and an expired link.
- **Remaining limitations:** Real e-mail delivery not tested. Needs the redirect URL set in Supabase.

## LDC-008 - Profile photo is stored inside the authentication token

- **Severity:** HIGH
- **Status:** FIXED
- **Files:** `services/avatar.ts`, `components/ProfileView.tsx`, migration 0004
- **Solution:** Photos go to storage; the account holds only a short address. Embedded photos are moved at the next profile visit.
- **Tests and results:** Browser: with a photo the token is 453 characters (24,770 before). Folder policy tested on Postgres.
- **Remaining limitations:** Moving an old embedded photo was not run in a browser. Not tested on real Supabase Storage.

## LDC-009 - Bible text appears to be the NVI, with no licence recorded

- **Severity:** HIGH
- **Status:** FIXED (2026-12-30; was BLOCKED)
- **Files:** `public/bible/nbv`, `services/bibleIndex.json`, `services/bibleService.ts`, `scripts/import-bible.mjs`, `components/InfoDialogs.tsx`, `components/ReadingView.tsx`, `api/_lib/prompt.ts`, `README.md`
- **Solution:** The text is now the Biblica Open Nova Bíblia Viva (CC BY-SA 4.0), chosen by the owner. Credit appears after each chapter, in Help, in shared and copied text, and beside the files. The AI does not present quotes as a given translation.
- **Alternatives examined:** NVI copies on GitHub: none carries permission from Biblica. NVI through the YouVersion Platform: built in commit `585fdf9`, set aside because of an unpublished request limit. Bíblia Livre (CC BY 3.0 BR): more literal, older language, in commit `fe4f4bb`. Bíblia Portuguesa Mundial: unreviewed draft.
- **Tests and results:** `bible-data.test.ts`: 66 books, 1,189 chapters, 31,105 verses, none empty, credit present. Every verse matches the source file apart from spacing. Browser at 390x844: Psalm 23, John 3:16, scrolling across seven chapters with at most 0.5 px of drift, no console errors.
- **Remaining limitations:** The translation is freer than the NVI. Judges 5 has one verse more than the NVI and Revelation 12 one fewer. Passages saved before keep the old wording. The NVI text remains in the history of the public repository, and on the live site until publication.

## LDC-010 - Long press selects and immediately deselects a verse with a mouse

- **Severity:** MEDIUM
- **Status:** VALIDATED
- **Files:** `components/VerseParagraph.tsx`
- **Solution:** Pointer events; the click that ends a long press is ignored.
- **Tests and results:** `screens.test.tsx`; browser: "1 sel.", then "2 sel.".
- **Remaining limitations:** Events were synthetic; not tested on a physical phone.

## LDC-011 - Job and Acts are mislabelled, and Acts is listed in the Old Testament

- **Severity:** MEDIUM
- **Status:** VALIDATED
- **Files:** `services/bibleService.ts`, `services/api.ts`
- **Solution:** Correct names and Testament for Job and Acts; older saved names still match.
- **Tests and results:** `references.test.ts`, `api.test.ts`.
- **Remaining limitations:** None known.

## LDC-012 - Saved verses do not open their passage

- **Severity:** MEDIUM
- **Status:** VALIDATED
- **Files:** `services/references.ts`, `components/JournalView.tsx`
- **Solution:** Saved references are parsed into passages.
- **Tests and results:** `references.test.ts`, `screens.test.tsx`; browser.
- **Remaining limitations:** None known.

## LDC-013 - Signed-out actions report false success or nothing

- **Severity:** MEDIUM
- **Status:** VALIDATED
- **Files:** `services/api.ts`, `components/ReadingView.tsx`
- **Solution:** Writes without a session fail visibly.
- **Tests and results:** `api.test.ts`.
- **Remaining limitations:** None known.

## LDC-014 - Failures are hidden or shown as empty content

- **Severity:** MEDIUM
- **Status:** VALIDATED
- **Files:** `components/LoadError.tsx`, `components/ErrorBoundary.tsx`, all screens
- **Solution:** Failures show a message and a retry.
- **Tests and results:** `screens.test.tsx`; browser with injected failures.
- **Remaining limitations:** None known.

## LDC-015 - Interrupted AI replies leave a stuck, unsaved message

- **Severity:** MEDIUM
- **Status:** VALIDATED
- **Files:** `services/chatService.ts`, `components/ChatView.tsx`
- **Solution:** An interrupted reply is marked, can be retried and is not saved.
- **Tests and results:** `chat-view.test.tsx`; browser: notice when saving fails.
- **Remaining limitations:** None known.

## LDC-016 - Dependencies have known vulnerabilities and include unused Firebase packages

- **Severity:** MEDIUM
- **Status:** VALIDATED
- **Files:** `package.json`, `package-lock.json`
- **Solution:** Firebase removed, dependencies updated. Vitest moved to version 5 because its fixes had no compatible release.
- **Tests and results:** `npm audit`: 0 (38 before). Build and tests pass.
- **Remaining limitations:** None known.

## LDC-017 - Tailwind is compiled in the browser from an external CDN

- **Severity:** MEDIUM
- **Status:** VALIDATED
- **Files:** `tailwind.config.js`, `postcss.config.js`, `index.css`, `index.html`
- **Solution:** Tailwind is compiled in the build with the same theme.
- **Tests and results:** No CDN reference in the build; screens reviewed at five sizes.
- **Remaining limitations:** Comparison with the earlier look was by eye.

## LDC-018 - Database schema is incomplete and has no migrations

- **Severity:** MEDIUM
- **Status:** FIXED
- **Files:** `supabase/migrations/`
- **Solution:** Five ordered migrations that can be run again; they add and never remove data.
- **Tests and results:** Executed twice on in-process Postgres; row level security confirmed on every table.
- **Remaining limitations:** Not applied to the real database. Back it up first.

## LDC-019 - Core reading features cannot be used by keyboard or screen reader

- **Severity:** MEDIUM
- **Status:** VALIDATED
- **Files:** `components/Modal.tsx`, `components/VerseParagraph.tsx`, `components/BottomNav.tsx`, all screens
- **Solution:** Keyboard verse selection, real dialogs with Escape and focus return, labels, names and announcements.
- **Tests and results:** `screens.test.tsx`; browser scan: no unnamed button.
- **Remaining limitations:** No test with a real screen reader.

## LDC-020 - Yellow and grey text is too faint on light backgrounds

- **Severity:** MEDIUM
- **Status:** VALIDATED
- **Files:** All screens, `tailwind.config.js`
- **Solution:** Darker gold for text on light backgrounds; brand yellow kept for fills.
- **Tests and results:** Browser scan: 90 screen states met 4.5:1 for text (3:1 for icons).
- **Remaining limitations:** Disabled buttons and the selection toolbar were outside the scan.

## LDC-021 - The whole Bible is downloaded and parsed before the first verse

- **Severity:** MEDIUM
- **Status:** VALIDATED
- **Files:** `services/bibleService.ts`, `services/bibleIndex.json`, `public/bible/`, `App.tsx`, `vercel.json`
- **Solution:** One file per book, loaded when needed. Chat, Journal and Profile load on first use.
- **Tests and results:** All 66 files compared equal to the original. Largest book: 75 KB compressed. All 1,189 chapters walk in both directions.
- **Remaining limitations:** No mobile-network timing.

## LDC-022 - Infinite reading keeps every chapter and queries favourites repeatedly

- **Severity:** MEDIUM
- **Status:** VALIDATED
- **Files:** `components/ReadingView.tsx`, `services/api.ts`
- **Solution:** At most ten chapters stay on the page; favourites load once.
- **Tests and results:** Browser: position moved 0.5 px at most while chapters were added and removed.
- **Remaining limitations:** None known.

## LDC-023 - Reading streak uses UTC and stops at 30 days

- **Severity:** MEDIUM
- **Status:** VALIDATED
- **Files:** `services/streak.ts`, `services/api.ts`
- **Solution:** Local calendar day and full history.
- **Tests and results:** `api.test.ts`: 45-day streak, late evening, month change.
- **Remaining limitations:** Days recorded earlier in UTC stay as they are.

## LDC-024 - No automated tests, lint or continuous integration

- **Severity:** MEDIUM
- **Status:** FIXED
- **Files:** `tests/`, `.github/workflows/ci.yml`
- **Solution:** 86 automated tests and a CI workflow for types, tests and build.
- **Tests and results:** The same commands passed in a clean clone.
- **Remaining limitations:** CI itself runs only after a push. There is no lint step.

## LDC-025 - Privacy: no account deletion, notice or export

- **Severity:** MEDIUM
- **Status:** FIXED
- **Files:** `services/account.ts`, `components/DataSettings.tsx`, `components/InfoDialogs.tsx`, migration 0005
- **Solution:** Privacy notice, AI disclosure, data export and account deletion with typed confirmation. The encryption claim was removed.
- **Tests and results:** Postgres: deletion removes every row of the caller and nobody else. Browser: export and deletion requests.
- **Remaining limitations:** The notice needs legal review and a contact channel. Deletion not run on real Supabase.

## LDC-026 - Multi-verse notes attach to the wrong verse

- **Severity:** LOW
- **Status:** VALIDATED
- **Files:** `components/ReadingView.tsx`
- **Solution:** Notes attach to the lowest selected verse.
- **Tests and results:** `screens.test.tsx`.
- **Remaining limitations:** None known.

## LDC-027 - Controls with no action

- **Severity:** LOW
- **Status:** VALIDATED
- **Files:** `components/ProfileView.tsx`, `components/ChatView.tsx`, `components/JournalView.tsx`
- **Solution:** Back arrow, Journal search and Help work. The Notifications entry, which had no feature behind it, became Privacy.
- **Tests and results:** `screens.test.tsx`; browser.
- **Remaining limitations:** None known.

## LDC-028 - Book search requires exact accents

- **Severity:** LOW
- **Status:** VALIDATED
- **Files:** `components/ReadingView.tsx`
- **Solution:** Search ignores accents.
- **Tests and results:** `screens.test.tsx`.
- **Remaining limitations:** None known.

## LDC-029 - Desktop and landscape layout breaks out of the app column

- **Severity:** LOW
- **Status:** VALIDATED
- **Files:** `App.tsx`, `components/BottomNav.tsx`, all screens
- **Solution:** Header, button and menu stay in the app column; compact menu in landscape.
- **Tests and results:** Browser at 320, 390, 768, 844x390 and 1280 px: no overflow.
- **Remaining limitations:** None known.

## LDC-030 - SEO, sharing metadata and security headers are missing

- **Severity:** LOW
- **Status:** FIXED
- **Files:** `index.html`, `vercel.json`, `public/icon.svg`, `public/robots.txt`
- **Solution:** Description, sharing tags, icon, robots, content policy and other security headers.
- **Tests and results:** Local server using the rules of `vercel.json`: no blocked resource.
- **Remaining limitations:** Not seen on a Vercel preview. Sharing image, canonical and sitemap need the public domain.

## LDC-031 - Obsolete code and inaccurate documentation

- **Severity:** LOW
- **Status:** VALIDATED
- **Files:** `README.md`, `.env.example`, `CLAUDE.md`, `AGENTS.md`, `App.tsx`
- **Solution:** README rewritten. Mission Control and the devotionals service were kept; Mission Control no longer loads with the app.
- **Tests and results:** Clean clone: install, checks, build and dev server worked.
- **Remaining limitations:** Mission Control still shows invented statuses if someone links to it.

## LDC-032 - Local environment issues

- **Severity:** INFORMATIONAL
- **Status:** VALIDATED
- **Files:** `.gitattributes`, project `node_modules`
- **Solution:** Consistent line endings; dependencies reinstalled for this Mac.
- **Tests and results:** Types, tests and build pass in the project folder.
- **Remaining limitations:** None known.

# Second audit

Date: 2026-12-30. Branch: `fix/second-audit`, from `main` at `29903da`. 13 VALIDATED, 1 FIXED (LDC-042).

## LDC-033 - Adding browser notes to the account deletes a note

- **Severity:** HIGH
- **Status:** VALIDATED
- **Files:** `services/verseMarks.ts`
- **Solution:** When the verse already has a note in the account, both texts are kept, the account's first.
- **Tests and results:** `api.test.ts`; fails on the old code.
- **Remaining limitations:** Notes already lost this way cannot be recovered.

## LDC-034 - Closing the note editor discards unsaved text

- **Severity:** MEDIUM
- **Status:** VALIDATED
- **Files:** `components/ReadingView.tsx`, `components/JournalView.tsx`
- **Solution:** Closing, Escape and clicking outside ask first when the text changed. Length limits were added.
- **Tests and results:** `second-audit.test.tsx`; browser.
- **Remaining limitations:** None known.

## LDC-035 - The e-mail being typed in the profile is erased when the session renews

- **Severity:** MEDIUM
- **Status:** VALIDATED
- **Files:** `components/ProfileView.tsx`
- **Solution:** The form resets only when the stored values change.
- **Tests and results:** `second-audit.test.tsx`.
- **Remaining limitations:** None known.

## LDC-036 - Sign-in messages appear in English or mislead

- **Severity:** MEDIUM
- **Status:** VALIDATED
- **Files:** `services/authErrors.ts`, `components/AuthView.tsx`, `components/NewPasswordView.tsx`, `components/ProfileView.tsx`
- **Solution:** Portuguese messages. Sign-up with an existing address no longer promises an e-mail that never arrives.
- **Tests and results:** `second-audit.test.tsx`.
- **Remaining limitations:** Unknown errors use a general message.

## LDC-037 - The icon font downloads every icon

- **Severity:** MEDIUM
- **Status:** VALIDATED
- **Files:** `index.html`
- **Solution:** Only the icons in use are requested: 14 KB instead of 1,147 KB.
- **Tests and results:** `icons.test.ts` fails when a used icon is not listed; browser.
- **Remaining limitations:** New icons must be added to the list.

## LDC-038 - The theme is applied only by the reading screen

- **Severity:** LOW
- **Status:** VALIDATED
- **Files:** `services/theme.ts`, `index.tsx`
- **Solution:** Applied before the first screen is drawn.
- **Tests and results:** `second-audit.test.tsx`.
- **Remaining limitations:** None known.

## LDC-039 - Text size and reading position are lost when changing tab

- **Severity:** LOW
- **Status:** VALIDATED
- **Files:** `components/ReadingView.tsx`
- **Solution:** Both are saved on the device, the position by verse.
- **Tests and results:** `second-audit.test.tsx`; browser: Psalm 119:95 kept over tab changes and reloads.
- **Remaining limitations:** None known.

## LDC-040 - Signed-out readers are told their diary is empty

- **Severity:** MEDIUM
- **Status:** VALIDATED
- **Files:** `components/JournalView.tsx`
- **Solution:** The screen invites them to sign in.
- **Tests and results:** `second-audit.test.tsx`; browser.
- **Remaining limitations:** None known.

## LDC-041 - The chat pulls the reader down while a reply arrives

- **Severity:** LOW
- **Status:** VALIDATED
- **Files:** `components/ChatView.tsx`
- **Solution:** It follows the reply only when the reader is at the end. A new conversation waits for the history.
- **Tests and results:** `second-audit.test.tsx`; browser.
- **Remaining limitations:** None known.

## LDC-042 - The database grants more access than the app needs

- **Severity:** LOW
- **Status:** FIXED
- **Files:** `supabase/migrations/20261230000100_tighten_access.sql`
- **Solution:** Unneeded privileges, a duplicate policy and four redundant indexes removed; policies read the user once per query.
- **Tests and results:** `migrations.test.ts`, run twice on Postgres.
- **Remaining limitations:** **Not applied to production.** Row level security already protects the data there. The migration works with the old and the new code.

## LDC-043 - Journal: items missing, badly shown or impossible to remove

- **Severity:** LOW
- **Status:** VALIDATED
- **Files:** `components/JournalView.tsx`, `components/Markdown.tsx`, `services/api.ts`
- **Solution:** Lists go past 1,000 items, line breaks and formatting are shown, and saved items can be removed after confirmation.
- **Tests and results:** `api.test.ts`, `second-audit.test.tsx`; browser.
- **Remaining limitations:** None known.

## LDC-044 - The streak misses a day when the app stays open

- **Severity:** LOW
- **Status:** VALIDATED
- **Files:** `components/ReadingView.tsx`
- **Solution:** The day is recorded when the app is shown again.
- **Tests and results:** `second-audit.test.tsx`.
- **Remaining limitations:** None known.

## LDC-045 - The assistant's picture loads from another site

- **Severity:** LOW
- **Status:** VALIDATED
- **Files:** `public/ai-avatar.png`, `components/ChatView.tsx`
- **Solution:** Served by the app: 11 KB instead of 234 KB.
- **Tests and results:** Browser.
- **Remaining limitations:** None known.

## LDC-046 - Turning the phone or changing the text size loses the place

- **Severity:** MEDIUM
- **Status:** VALIDATED
- **Files:** `components/ReadingView.tsx`, `components/VerseParagraph.tsx`
- **Solution:** The verse being read stays in place whenever the text is laid out again, including when the font arrives late.
- **Tests and results:** Browser: 390, 844x390 and 390 px, three text sizes and three reloads, verse 95 kept; no jump over 0.5 px across six chapter insertions.
- **Remaining limitations:** No automated test: the test environment has no layout.

## Account and privacy additions (2026-12-30)

- **Leaked passwords:** `services/passwordCheck.ts` checks new passwords against Have I Been Pwned with only five characters of a hash. It replaces the Supabase setting, which may need a paid plan. It runs in the browser, so it guides honest users and does not stop direct calls to Supabase.
- **Consent:** sign-up requires accepting the privacy notice, because notes can reveal religious belief.
- **Privacy notice:** purpose, retention, processing abroad and withdrawal added. `CONTACT_EMAIL` shows a contact address when set.
- **Tests:** `second-audit.test.tsx`; browser.

# Security and privacy audit (2026-12-30)

Branch: `fix/security-audit`, from `main` at `dcdbff0`. FIXED means the proof still needs production or the owner.

## LDC-047 - The AI endpoint can be used to run up costs

- **Severity:** HIGH
- **Status:** FIXED
- **Files:** `api/chat.ts`, `api/_lib/prompt.ts`, `vercel.json`, `services/chatService.ts`, migration `20261230000200`
- **Solution:** 6 questions a minute and 50 a day per user, 1,000 a day for the whole app. The session is checked before the body is read; size, time and reply length are limited; other sites are refused; safety filters are on and the assistant gives emergency contacts. The browser policy names only this Supabase project.
- **Tests and results:** `chat-endpoint.test.ts`, `chat-view.test.tsx`, `consent.test.tsx`, `migrations.test.ts`.
- **Remaining limitations:** Not run against real Gemini. No limit per IP address: it needs a Vercel firewall rule.

## LDC-048 - One account can fill the database and the photo storage

- **Severity:** MEDIUM
- **Status:** FIXED
- **Files:** migration `20261230000200`
- **Solution:** Limits of rows and megabytes per user on every personal table, and five photo files. They are far above normal use.
- **Tests and results:** `migrations.test.ts`.
- **Remaining limitations:** Many accounts together could still fill it. Sign-up has no CAPTCHA.

## LDC-049 - Consent is not recorded and the privacy notice is incomplete

- **Severity:** HIGH
- **Status:** FIXED
- **Files:** `components/ConsentGate.tsx`, `components/ConsentFields.tsx`, `components/InfoDialogs.tsx`, `services/consent.ts`, `services/account.ts`, migration `20261230000200`
- **Solution:** Two separate statements, stored with version and server date; existing accounts are asked once. The notice covers responsibility, legal basis, recipients, countries, age, rights and the ANPD. The export includes usage counters and consent.
- **Tests and results:** `consent.test.tsx`, `migrations.test.ts`; browser at 390x844.
- **Remaining limitations:** The owner must set `CONTACT_NAME`. Needs legal review. Age is self-declared.

## LDC-050 - New database tables are open by default

- **Severity:** LOW
- **Status:** FIXED
- **Files:** migration `20261230000200`
- **Solution:** Default permissions removed: each migration grants what the app needs.
- **Tests and results:** `migrations.test.ts`.
- **Remaining limitations:** Defaults of `supabase_admin` belong to the platform and stay.

## LDC-051 - The bottom navigation hides the contact address in the privacy notice

- **Severity:** MEDIUM
- **Status:** VALIDATED
- **Files:** `components/AuthView.tsx`
- **Solution:** The dialog is outside the container that kept it underneath.
- **Tests and results:** Browser at 390x844: the end of the notice is visible from sign-in and from the chat.
- **Remaining limitations:** No automated test: the test environment has no layout.

## LDC-052 - New passwords can have six characters

- **Severity:** LOW
- **Status:** FIXED
- **Files:** `services/passwordCheck.ts`, `components/AuthView.tsx`, `components/NewPasswordView.tsx`, `components/ProfileView.tsx`
- **Solution:** Eight characters for new passwords; existing ones keep working.
- **Tests and results:** Type check; code review.
- **Remaining limitations:** The browser check can be bypassed until the owner sets the same minimum in Supabase.
