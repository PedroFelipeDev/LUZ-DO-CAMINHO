# Luz do Caminho - Audit Report

Date: 2026-12-28. Baseline: `main` at `04dfe8a`. Scope: Phases 01 and 02. No application file was changed.

## Executive Summary

**Production readiness: not ready.** The app builds, the reading screen is solid and the visual identity is coherent. However, the AI key is exposed by design, and several paths lose or mix up user content.

Main risks:

1. Public AI key and unrestricted use (LDC-001).
2. Loss of notes and saved replies (LDC-002, LDC-003).
3. Private notes visible to another account on the same browser (LDC-004).
4. Unconfirmed rights to the Bible text (LDC-009).

| Severity | Count |
|---|---|
| CRITICAL | 1 |
| HIGH | 8 |
| MEDIUM | 16 |
| LOW | 6 |
| INFORMATIONAL | 1 |
| **Total** | **32** |

### Tests executed

All browser tests used an isolated copy of the committed code, a production build, a local in-memory stand-in for Supabase, a simulated Gemini response and synthetic data. The copy differs from the working tree only in line endings.

| Check | Expected | Actual | Result |
|---|---|---|---|
| Build in the project folder (`vite build`) | Success | Missing macOS Rollup package | FAIL (environment, LDC-032) |
| Clean install and build (`npm ci --ignore-scripts`, `vite build`) | Success | Success, with bundle-size warning | PASS |
| `tsc --noEmit` | 0 errors | 0 errors | PASS |
| `tsc --noEmit --strict` (not configured by the project) | Informative | 3 errors | INFO |
| Lint, unit, integration and end-to-end suites | Present | None exist | NOT AVAILABLE |
| `npm audit` | No high or critical | 38 vulnerable packages | FAIL |
| Secret pattern scan of Git history | No secrets | No match for the patterns searched | PASS |
| Bible data integrity | 66 complete books | Complete; 2 abbreviation mismatches | PARTIAL |
| Verse navigation, 4 passages | All in view | 3 of 4 | FAIL |
| Sign-in, wrong password, logout | Correct messages | Correct | PASS |
| Streaming reply and persistence | Stored and displayed | Correct | PASS |
| Saving AI replies | All retained | Lost | FAIL |
| Failure injection (database, Bible file, stream, settings) | Clear message | Hidden or blank | FAIL |
| Account switch isolation in the browser | No shared data | Notes leaked | FAIL |
| Layout at 320, 390, 768, 844 and 1280 px | Aligned | Mobile good; wide and landscape issues | PARTIAL |
| Keyboard, semantics and contrast | WCAG 2.2 AA | Multiple failures | FAIL |

### Not tested

- The real Supabase project: actual RLS, e-mail delivery, backups, storage limits and data.
- Real Gemini replies, model availability and content quality.
- The deployed site, physical phones, Safari, Firefox and screen readers.
- Lighthouse and Core Web Vitals. Browser timings were discarded because the test pane was in the background.
- Sign-up confirmation, e-mail change and password change were reviewed in code only.

## Project Overview

- **Stack:** React 19, TypeScript 5.8, Vite 6, Tailwind from a CDN, Supabase (authentication and database), Gemini through `@google/genai`, Vercel configuration.
- **Architecture:** a single-page app with no server of its own. `App.tsx` switches four tabs in memory; there are no URLs per screen.
- **Modules:** Reading (1,394 lines, the most connected part), Chat, Journal, Profile/Authentication, and an unreachable Mission Control screen.
- **Documentation:** only a generic README. There is no CLAUDE.md, AGENTS.md or architecture document. Intended behaviour was inferred from code, interface text and commit history.
- **Graphify:** version 0.9.130 is installed but not configured in this project. It was run on the isolated copy (120 nodes, 226 relationships, no import cycles).
- **Test coverage:** none.

### Performance baseline

| Item | Raw | Compressed |
|---|---|---|
| App script | 862,898 B | 222,409 B |
| Bible data | 4,595,506 B | 1,318,780 B |
| HTML | 2,775 B | 1,144 B |

## Detailed Findings

## A. Confirmed defects

### LDC-001 - Gemini API key is shipped to every visitor

- **Category:** Security
- **Severity:** CRITICAL
- **Confidence:** High
- **Type:** Confirmed defect
- **Affected files:** `services/geminiService.ts:10`, `.env`
- **Description:** The browser calls Gemini directly, using a key Vite inlines into the public JavaScript.
- **Root cause:** There is no server-side component; a `VITE_` variable is public by design.
- **Evidence:** A build made with a dummy key contained that key in `dist/assets/*.js`, and the browser sent it in `x-goog-api-key`. The existing local `dist/` contains one string in Google key format (not printed or used). No Google key pattern was found in Git history.
- **User impact:** Anyone can copy the key and consume the owner's quota or generate charges. Sign-in is not required to use the chat, and there is no rate limit.
- **Recommended solution:** Move the call to a server endpoint (Vercel Function or Supabase Edge Function) that validates the session, limits usage and holds the key in a non-`VITE_` variable. Rotate the current key if any build containing it was ever deployed or shared.
- **Complexity:** High
- **Dependencies:** Decision D1; manual key rotation
- **Regression risks:** Streaming and history must keep working through the proxy
- **Acceptance criteria:** No key in any built asset; unauthenticated and over-limit calls are rejected; streaming still works

### LDC-002 - Saving AI replies deletes or overwrites earlier saved replies

- **Category:** Functional / data integrity
- **Severity:** HIGH
- **Confidence:** High
- **Type:** Confirmed defect
- **Affected files:** `components/ChatView.tsx:128-142`, `services/api.ts:5`
- **Description:** Every reply saved as favourite uses the reference `Chat AI`, and every reply saved as note uses the key `Chat`/0.
- **Root cause:** A toggle function and a per-chapter unique key are reused for content that has no unique reference.
- **Evidence:** Saving reply 1 then reply 2 as favourites left neither in the database, with two success messages. Saving both as notes left only reply 2. The Journal shows the note as "CHAT - Capítulo 1", and opening it lands on Genesis 1.
- **User impact:** Silent loss of user content while the app reports success.
- **Recommended solution:** Give saved replies their own table or a unique reference; use insert rather than toggle; give them their own Journal card.
- **Complexity:** Medium
- **Dependencies:** Schema change (LDC-018)
- **Regression risks:** Existing `Chat AI`/`Chat` rows need to stay readable
- **Acceptance criteria:** Saving N replies yields N retrievable entries

### LDC-003 - A failed note read leads to the existing note being overwritten

- **Category:** Functional / data integrity
- **Severity:** HIGH
- **Confidence:** High
- **Type:** Confirmed defect
- **Affected files:** `services/api.ts:124`, `components/ReadingView.tsx:953-977`
- **Description:** `getNote` ignores the query error and returns an empty string, so the editor opens blank and Save upserts over the stored note.
- **Root cause:** The `error` field is discarded.
- **Evidence:** With an injected HTTP 500 on the note read, the editor opened empty; saving replaced `NOTA ORIGINAL IMPORTANTE` with the new text.
- **User impact:** Permanent loss of a personal note after a brief network failure.
- **Recommended solution:** Throw on error; show a retry state; block saving until the read succeeds.
- **Complexity:** Low
- **Dependencies:** None
- **Regression risks:** Low
- **Acceptance criteria:** With the read failing, saving is impossible and the stored note is intact

### LDC-004 - Verse notes and highlights stay on the device and leak between accounts

- **Category:** Privacy / data integrity
- **Severity:** HIGH
- **Confidence:** High
- **Type:** Confirmed defect
- **Affected files:** `components/ReadingView.tsx:357,392,591-635`, `components/JournalView.tsx:36`, `components/ProfileView.tsx:77`
- **Description:** Verse notes and highlights live in unscoped `localStorage` keys, are never sent to Supabase and survive logout.
- **Root cause:** The feature was added without a backend table or per-user key.
- **Evidence:** User A's note was absent from the database, remained after logout and was displayed in user B's Journal.
- **User impact:** Private reflections are visible to the next person using the browser; notes vanish on another device or when storage is cleared, despite the sync promise on the sign-in screen.
- **Recommended solution:** Add `verse_notes` and `highlights` tables with RLS, migrate local data once with consent, and scope or clear local data at logout.
- **Complexity:** High
- **Dependencies:** LDC-018; Decision D2
- **Regression risks:** Local data must not be lost in migration
- **Acceptance criteria:** User B never sees user A's data; notes appear on a second device

### LDC-005 - Chat history loads the oldest 50 messages, not the latest

- **Category:** Functional
- **Severity:** HIGH
- **Confidence:** High
- **Type:** Confirmed defect
- **Affected files:** `services/api.ts:183-200`
- **Description:** The query sorts ascending and then limits to 50.
- **Root cause:** The limit is applied to the wrong end; the comment says "last 50".
- **Evidence:** With 60 stored messages the chat showed messages 1-50, and the same old history was sent to the model.
- **User impact:** After 50 messages, recent conversation disappears on reload and the AI answers with outdated context. "New conversation" also reverts on reload.
- **Recommended solution:** Order descending, limit 50, reverse; add a conversation identifier.
- **Complexity:** Low
- **Dependencies:** None (identifier needs LDC-018)
- **Regression risks:** Low
- **Acceptance criteria:** With 60 messages, 11-60 are displayed in order

### LDC-006 - Selecting a verse can open the wrong chapter

- **Category:** Functional
- **Severity:** HIGH
- **Confidence:** High
- **Type:** Confirmed defect
- **Affected files:** `components/ReadingView.tsx:931-950,777-816`
- **Description:** The smooth scroll to the chosen verse competes with infinite scroll, which inserts earlier chapters at the same time.
- **Root cause:** A fixed 100 ms delay is not coordinated with chapter insertion.
- **Evidence:** At 390x844, choosing Psalm 23:1 ended at Psalm 22:1, with the target 4,686 px down. John 3:16, Psalm 119:105 and Romans 8:28 worked.
- **User impact:** The main navigation path fails for some passages, probably those near the start of a chapter.
- **Recommended solution:** Suspend upward loading during programmatic navigation and position after layout settles.
- **Complexity:** Medium
- **Dependencies:** None
- **Regression risks:** Infinite scroll behaviour
- **Acceptance criteria:** A table of first, middle and last verses across short and long chapters all land in view

### LDC-008 - Profile photo is stored inside the authentication token

- **Category:** Architecture / reliability
- **Severity:** HIGH
- **Confidence:** Medium
- **Type:** Confirmed defect
- **Affected files:** `components/ProfileView.tsx:118-134`
- **Description:** The photo is saved as base64 in `user_metadata`, which Supabase includes in the access token sent with every request.
- **Root cause:** User metadata is used as file storage.
- **Evidence:** A synthetic 18 KB photo made the token 24,770 characters. The local test server then failed every data request. That double mimics Supabase's token format, so the limit of the real gateway is untested.
- **User impact:** Slower requests for everyone with a photo and possibly an account that cannot load data. It may be related to the earlier logout 403, which was not verified.
- **Recommended solution:** Use a Supabase Storage bucket and save only the URL; clear existing base64 values.
- **Complexity:** Medium
- **Dependencies:** Manual: Storage bucket and policies
- **Regression risks:** Existing photos need migration
- **Acceptance criteria:** Token size is unchanged after uploading a photo

### LDC-010 - Long press selects and immediately deselects a verse with a mouse

- **Category:** Functional
- **Severity:** MEDIUM
- **Confidence:** Medium
- **Type:** Confirmed defect
- **Affected files:** `components/ReadingView.tsx:69-109`
- **Description:** After the 700 ms press selects the verse, the click fired on release toggles it off.
- **Root cause:** The click that ends a long press is not suppressed.
- **Evidence:** Simulated mouse events left the header at "0 sel."; the next tap selected normally. Physical touch devices were not tested and may differ.
- **User impact:** The first selection appears broken on computers.
- **Recommended solution:** Use pointer events and ignore the click following a long press.
- **Complexity:** Low
- **Dependencies:** None
- **Regression risks:** Touch scrolling versus press
- **Acceptance criteria:** One long press yields exactly one selected verse with mouse and touch

### LDC-011 - Job and Acts are mislabelled, and Acts is listed in the Old Testament

- **Category:** Functional / data
- **Severity:** MEDIUM
- **Confidence:** High
- **Type:** Confirmed defect
- **Affected files:** `services/bibleService.ts:31,57`, `components/ReadingView.tsx:37`
- **Description:** The data uses `jó` and `atos`, while the code expects `job` and `at`.
- **Root cause:** Abbreviation mismatch between data and lookup tables.
- **Evidence:** The picker shows 40 Old and 26 New Testament books, with "atos" and "jó" in lower case. The rest of the data is sound: 66 books, standard chapter counts, 31,105 verses, none empty.
- **User impact:** Visible content error in a Bible app; favourites are saved with wrong book names.
- **Recommended solution:** Correct both tables and add a data-consistency test.
- **Complexity:** Low
- **Dependencies:** None
- **Regression risks:** Existing favourites named "atos N" or "jó N" need compatibility
- **Acceptance criteria:** 39/27 split and correct names

### LDC-012 - Saved verses do not open their passage

- **Category:** Functional
- **Severity:** MEDIUM
- **Confidence:** High
- **Type:** Confirmed defect
- **Affected files:** `components/JournalView.tsx:117-144`
- **Description:** The parser only accepts references ending in a chapter number.
- **Root cause:** The pattern does not cover `Book C:V`, ranges or lists.
- **Evidence:** Opening "João 3:16" went to Genesis 1 (last-read position); "João 3" worked.
- **User impact:** Saved verses cannot be used as bookmarks.
- **Recommended solution:** Store structured references, or parse chapter and verse, and scroll to the verse.
- **Complexity:** Low
- **Dependencies:** LDC-006
- **Regression risks:** Low
- **Acceptance criteria:** All generated reference formats open the right verse

### LDC-013 - Signed-out actions report false success or nothing

- **Category:** Functional / UX
- **Severity:** MEDIUM
- **Confidence:** High
- **Type:** Confirmed defect
- **Affected files:** `components/ChatView.tsx:128`, `components/ReadingView.tsx:681`, `services/api.ts:5,100`
- **Description:** Service functions return `false` when signed out, which callers ignore or confuse with "removed".
- **Root cause:** Ambiguous return values.
- **Evidence:** Signed out, saving an AI reply displayed "Resposta salva nos favoritos!" with nothing stored; the header bookmark gave no feedback.
- **User impact:** Users believe content was saved.
- **Recommended solution:** Return explicit results and prompt sign-in consistently.
- **Complexity:** Low
- **Dependencies:** None
- **Regression risks:** Low
- **Acceptance criteria:** Every protected action shows a sign-in prompt when signed out

### LDC-014 - Failures are hidden or shown as empty content

- **Category:** Error handling
- **Severity:** MEDIUM
- **Confidence:** High
- **Type:** Confirmed defect
- **Affected files:** `components/ReadingView.tsx:758`, `services/api.ts:72,124,139`, `components/ProfileView.tsx:95-147`, `services/supabase.ts`
- **Description:** Load errors are only logged. There is no error boundary.
- **Root cause:** No shared error-state pattern.
- **Evidence:** Missing Bible file: permanent "Carregando..." and an empty page. Favourites HTTP 500: "Nenhum capítulo salvo". Invalid image: no message. Missing Supabase settings: completely blank page.
- **User impact:** Users may think their data is gone and have no way to retry.
- **Recommended solution:** Add error boundary, retry states and distinct error results.
- **Complexity:** Medium
- **Dependencies:** None
- **Regression risks:** Low
- **Acceptance criteria:** Each injected failure shows a message and retry

### LDC-015 - Interrupted AI replies leave a stuck, unsaved message

- **Category:** Functional
- **Severity:** MEDIUM
- **Confidence:** High
- **Type:** Confirmed defect
- **Affected files:** `components/ChatView.tsx:55-115`
- **Description:** If the stream fails, the partial message remains in streaming state and an error bubble is added.
- **Root cause:** The error path does not finalise the placeholder.
- **Evidence:** A cut stream left the partial text with a blinking cursor. The question was stored without an answer.
- **User impact:** Confusing screen and unpaired history on the next load.
- **Recommended solution:** Finalise or discard the partial reply, add retry, and define how incomplete turns are saved.
- **Complexity:** Low
- **Dependencies:** LDC-001
- **Regression risks:** Low
- **Acceptance criteria:** A cut stream ends with a clear retry option and valid history

### LDC-016 - Dependencies have known vulnerabilities and include unused Firebase packages

- **Category:** Security / dependencies
- **Severity:** MEDIUM
- **Confidence:** High
- **Type:** Confirmed defect
- **Affected files:** `package.json`, `package-lock.json`
- **Description:** npm audit reports 38 vulnerable packages. `firebase-admin` and `firebase-functions` are unused in the current source.
- **Root cause:** Leftovers from the removed Firebase backend and an old lockfile.
- **Evidence:** 38 total: 6 critical, 15 high, 15 moderate, 2 low. In a scratch copy, removing Firebase reduced this to 19. Vite 6.4.1 is affected directly. Most affected packages are build or server libraries, so exposure in the browser is limited; the dev server listens on all interfaces (`vite.config.ts:10`).
- **User impact:** Mainly developer-machine and build risk.
- **Recommended solution:** Remove Firebase, apply compatible updates, bind the dev server to localhost, then re-audit. Avoid major upgrades here.
- **Complexity:** Low
- **Dependencies:** None
- **Regression risks:** Build regressions
- **Acceptance criteria:** No critical or high finding that has a compatible fix; build and tests pass

### LDC-017 - Tailwind is compiled in the browser from an external CDN

- **Category:** Performance / reliability
- **Severity:** MEDIUM
- **Confidence:** High
- **Type:** Confirmed defect
- **Affected files:** `index.html:7`
- **Description:** The app depends on the Tailwind development script at runtime.
- **Root cause:** AI Studio prototype setup carried into production.
- **Evidence:** The browser console states it should not be used in production.
- **User impact:** If the CDN is blocked or changes, the whole interface loses its styling; it also delays first display and prevents a strict content policy.
- **Recommended solution:** Install Tailwind in the build with the same theme and plugins.
- **Complexity:** Medium
- **Dependencies:** None
- **Regression risks:** Visual differences; compare screenshots
- **Acceptance criteria:** No request to the CDN; screens match the baseline

### LDC-018 - Database schema is incomplete and has no migrations

- **Category:** Database
- **Severity:** MEDIUM
- **Confidence:** High
- **Type:** Confirmed defect
- **Affected files:** `supabase_schema.sql`, `services/journalService.ts:29`
- **Description:** The `devotionals` table used by code is missing, and policies are not safe to re-run.
- **Root cause:** Schema was reconstructed by hand.
- **Evidence:** Source comparison. The file does define user-scoped RLS policies for the four user tables. Whether production matches the file, and its backups, was not verified.
- **User impact:** The database cannot be reliably rebuilt; actual access rules are unknown.
- **Recommended solution:** Adopt versioned migrations, compare with production read-only, add length limits.
- **Complexity:** Medium
- **Dependencies:** Manual: Supabase read access
- **Regression risks:** Applying to production needs a backup and your approval
- **Acceptance criteria:** A clean project can be built from migrations; user-isolation tests pass

### LDC-019 - Core reading features cannot be used by keyboard or screen reader

- **Category:** Accessibility
- **Severity:** MEDIUM
- **Confidence:** High
- **Type:** Confirmed defect
- **Affected files:** `components/ReadingView.tsx`, `components/AuthView.tsx`, `components/BottomNav.tsx`, `components/JournalView.tsx`
- **Description:** Verses and Journal cards are not focusable, dialogs are not declared, and labels are not linked to inputs.
- **Root cause:** Accessibility was not part of the component patterns.
- **Evidence:** No focusable verse; no dialog role; Escape does not close and focus does not enter the picker; sign-in inputs have 0 linked labels and no autocomplete; errors have no alert role; icon names such as "text_fields" act as button names; no `h1` or `main` on the reading screen.
- **User impact:** Blocks some users from selecting, annotating and navigating (WCAG 2.2 A/AA).
- **Recommended solution:** Add semantics, labels, focus management and a keyboard alternative to long press.
- **Complexity:** Medium
- **Dependencies:** LDC-010
- **Regression risks:** Low
- **Acceptance criteria:** Keyboard-only walkthrough passes; automated check has no serious issue

### LDC-020 - Yellow and grey text is too faint on light backgrounds

- **Category:** Accessibility / visual
- **Severity:** MEDIUM
- **Confidence:** High
- **Type:** Confirmed defect
- **Affected files:** `index.html:16`, all components
- **Description:** Brand yellow is used as text and icon colour on light backgrounds.
- **Root cause:** One brand token serves both backgrounds and text.
- **Evidence:** Yellow on light: 1.47:1; yellow bold text in chat: 1.52:1; white send icon on yellow: 1.52:1; grey-400: 2.54:1; chat labels: 3.12:1. The AA minimum is 4.5:1 for text and 3:1 for icons. Main text is 16.87:1.
- **User impact:** Verse numbers, active tab and emphasised AI text are hard to read.
- **Recommended solution:** Keep the brand yellow for fills; add a darker gold for text in light mode.
- **Complexity:** Low
- **Dependencies:** Decision D4
- **Regression risks:** Visual identity
- **Acceptance criteria:** Measured ratios meet AA in both themes

### LDC-021 - The whole Bible is downloaded and parsed before the first verse

- **Category:** Performance
- **Severity:** MEDIUM
- **Confidence:** High
- **Type:** Confirmed defect
- **Affected files:** `services/bibleService.ts:84`, `public/bible.json`
- **Description:** One 4.6 MB file (1.32 MB compressed) is needed to show one chapter; the app script is a single 863 KB bundle (222 KB compressed).
- **Root cause:** No per-book split or lazy loading.
- **Evidence:** Measured from the isolated production build. No mobile-network timing was collected.
- **User impact:** Slow first use and high data consumption on mobile networks.
- **Recommended solution:** Split by book with a small index, lazy-load Chat and Profile, add caching.
- **Complexity:** Medium
- **Dependencies:** LDC-011, D3
- **Regression risks:** Infinite scroll across books
- **Acceptance criteria:** Opening a chapter transfers under 150 KB of Bible data

### LDC-022 - Infinite reading keeps every chapter and queries favourites repeatedly

- **Category:** Performance
- **Severity:** MEDIUM
- **Confidence:** Medium
- **Type:** Confirmed defect
- **Affected files:** `components/ReadingView.tsx:166,444,849`
- **Description:** Chapters are never unloaded and each one queries its favourite status; the header queries again on changes.
- **Root cause:** No windowing or shared favourites state.
- **Evidence:** 29 chapters and 2,152 page elements after 15 s of scrolling. A short session made 12 favourites reads among 34 requests. No long task was recorded on this computer.
- **User impact:** Extra requests now; possible slowdown in long sessions on weak phones, not measured.
- **Recommended solution:** Load favourites once into shared state; limit rendered chapters if device measurements justify it.
- **Complexity:** Medium
- **Dependencies:** None
- **Regression risks:** Scroll position
- **Acceptance criteria:** One favourites query per session load

### LDC-023 - Reading streak uses UTC and stops at 30 days

- **Category:** Functional
- **Severity:** MEDIUM
- **Confidence:** High
- **Type:** Confirmed defect
- **Affected files:** `services/api.ts:205-285`
- **Description:** Dates are computed in UTC and only 30 logs are read.
- **Root cause:** Server date and local date are treated as equal.
- **Evidence:** 45 consecutive days displayed as 30. In São Paulo time, 28/12 at 21:30 is stored as 29/12.
- **User impact:** Wrong streaks for evening readers and loyal users.
- **Recommended solution:** Store the user's local date and calculate without the 30-row cap.
- **Complexity:** Low
- **Dependencies:** None
- **Regression risks:** Historical UTC rows
- **Acceptance criteria:** 45 days shows 45; 21:30 and 08:00 on one day count once

### LDC-026 - Multi-verse notes attach to the wrong verse

- **Category:** Functional
- **Severity:** LOW
- **Confidence:** High
- **Type:** Confirmed defect
- **Affected files:** `components/ReadingView.tsx:578`
- **Description:** Keys are sorted as text, so verse 10 comes before verse 2.
- **Root cause:** Text sort on numeric values.
- **Evidence:** A note on John 3:2 and 3:10 was stored under verse 10.
- **User impact:** The note marker appears on the wrong verse and may replace that verse's note.
- **Recommended solution:** Sort by verse number.
- **Complexity:** Low
- **Dependencies:** LDC-004
- **Regression risks:** None
- **Acceptance criteria:** The note attaches to the lowest verse

### LDC-027 - Controls with no action

- **Category:** UX
- **Severity:** LOW
- **Confidence:** High
- **Type:** Confirmed defect
- **Affected files:** `components/ProfileView.tsx:258,267`, `components/ChatView.tsx:155`, `components/JournalView.tsx:191`
- **Description:** Notifications, Help, the chat back arrow and the Journal search icon do nothing.
- **Root cause:** Placeholder design elements.
- **Evidence:** Notifications, Help and the back arrow caused no page change; the search icon has no handler in code.
- **User impact:** The product feels unfinished.
- **Recommended solution:** Implement or hide each one.
- **Complexity:** Low
- **Dependencies:** Decision D6
- **Regression risks:** None
- **Acceptance criteria:** Every visible control has an effect

### LDC-028 - Book search requires exact accents

- **Category:** UX
- **Severity:** LOW
- **Confidence:** High
- **Type:** Confirmed defect
- **Affected files:** `components/ReadingView.tsx:982`
- **Description:** Search compares raw text.
- **Root cause:** No accent normalisation.
- **Evidence:** "genesis" and "joao" return 0 results; "Gênesis" returns 1.
- **User impact:** Common typing fails.
- **Recommended solution:** Normalise accents on both sides.
- **Complexity:** Low
- **Dependencies:** None
- **Regression risks:** None
- **Acceptance criteria:** "genesis" and "joao" find the books

### LDC-029 - Desktop and landscape layout breaks out of the app column

- **Category:** UI
- **Severity:** LOW
- **Confidence:** High
- **Type:** Confirmed defect
- **Affected files:** `components/JournalView.tsx:150,350`, `components/BottomNav.tsx:21`, `App.tsx:32`
- **Description:** Fixed elements align to the window rather than the 480 px column.
- **Root cause:** `fixed` positioning outside the container.
- **Evidence:** At 1280x800 the Journal header and add button are far outside the column. At 844x390 the chat leaves room for about one message.
- **User impact:** Looks misaligned on tablets and computers.
- **Recommended solution:** Anchor these elements to the app container and compact the bars in landscape.
- **Complexity:** Low
- **Dependencies:** None
- **Regression risks:** Mobile layout
- **Acceptance criteria:** Screens align at 320, 390, 768, 1280 px and landscape

### LDC-031 - Obsolete code and inaccurate documentation

- **Category:** Maintainability
- **Severity:** LOW
- **Confidence:** High
- **Type:** Confirmed defect
- **Affected files:** `components/MissionControl.tsx`, `services/journalService.ts`, `index.html`, `README.md`, `vite.config.ts`, `src/`
- **Description:** Mission Control is unreachable and shows invented statuses; the devotionals service is never called; the import map and `/index.css` are unnecessary; animation classes have no plugin.
- **Root cause:** Leftovers from the prototype.
- **Evidence:** README says to set `GEMINI_API_KEY`, but the code reads `VITE_GEMINI_API_KEY`. Code search found no callers for the devotionals service. `animate-in` resolves to no animation.
- **User impact:** Setup confusion and misleading code.
- **Recommended solution:** Remove or finish each item after your decision; rewrite README and add `.env.example`.
- **Complexity:** Low
- **Dependencies:** Decision D6
- **Regression risks:** Do not remove planned features
- **Acceptance criteria:** Setup from README works on a clean machine

### LDC-032 - Local environment issues

- **Category:** Environment
- **Severity:** INFORMATIONAL
- **Confidence:** High
- **Type:** Confirmed defect
- **Affected files:** `node_modules/`, working tree
- **Description:** The project's dependencies were installed for another platform and are partly stored only in OneDrive. Eleven modified files differ only in line endings.
- **Root cause:** Project moved between Windows and macOS inside a synced folder.
- **Evidence:** The local build failed for a missing macOS Rollup package; a clean copy installed in 13 s and built successfully. `git diff --ignore-space-at-eol` is empty.
- **User impact:** The project does not currently build on this Mac; Git diffs are noisy.
- **Recommended solution:** Reinstall dependencies, preferably outside OneDrive, and add `.gitattributes`.
- **Complexity:** Low
- **Dependencies:** Your approval to touch `node_modules` and line endings
- **Regression risks:** None
- **Acceptance criteria:** Build passes locally; Git status is clean

## B. Suspected issues, missing features and improvements

### LDC-007 - There is no password recovery

- **Category:** Functional / authentication
- **Severity:** HIGH
- **Confidence:** High
- **Type:** Missing feature
- **Affected files:** `components/AuthView.tsx`
- **Description:** The sign-in screen has no "forgot password" action and the code has no reset flow.
- **Root cause:** Feature not implemented.
- **Evidence:** No reset text in the rendered form and no reset call in the source.
- **User impact:** A user who forgets the password loses access to all their data.
- **Recommended solution:** Add request and new-password screens with Supabase recovery.
- **Complexity:** Medium
- **Dependencies:** Manual: Supabase redirect URL and e-mail template
- **Regression risks:** Low
- **Acceptance criteria:** Full recovery flow works in a test project

### LDC-009 - Bible text appears to be the NVI, with no licence recorded

- **Category:** Legal / content
- **Severity:** HIGH
- **Confidence:** Medium
- **Type:** Suspected issue
- **Affected files:** `public/bible.json`, `types.ts:33`, `LICENSE`
- **Description:** The full text matches NVI wording and is served publicly and stored in a public GitHub repository.
- **Root cause:** No record of the text's source or permission.
- **Evidence:** Sampled verses (Genesis 1:1, John 3:16, John 14:27, Psalm 23:1) match NVI wording, and the AI prompt names the NVI. The repository's Apache-2.0 licence does not grant rights to a third-party translation.
- **User impact:** Possible copyright claim or takedown. This is a flag for verification, not legal advice.
- **Recommended solution:** Confirm permission with the rights holder or switch to a properly licensed or public-domain translation.
- **Complexity:** Medium
- **Dependencies:** Decision D3
- **Regression risks:** Verse numbering may differ between translations
- **Acceptance criteria:** Source and licence documented in the repository

### LDC-024 - No automated tests, lint or continuous integration

- **Category:** Quality
- **Severity:** MEDIUM
- **Confidence:** High
- **Type:** Recommended improvement
- **Affected files:** Repository
- **Description:** There is no test or lint script and no CI workflow.
- **Root cause:** Prototype process.
- **Evidence:** `package.json` has only `dev`, `build` and `preview`; no test files. Type check passes; strict mode reports 3 errors.
- **User impact:** Regressions such as those above are not caught.
- **Recommended solution:** Add a small unit and browser test set for corrected defects, plus type check and build in CI.
- **Complexity:** Medium
- **Dependencies:** None
- **Regression risks:** None
- **Acceptance criteria:** CI runs types, tests and build on each change

### LDC-025 - Privacy: no account deletion, notice or export

- **Category:** Privacy / LGPD
- **Severity:** MEDIUM
- **Confidence:** Medium
- **Type:** Missing feature
- **Affected files:** `components/AuthView.tsx:226`, `components/ProfileView.tsx`, `components/ChatView.tsx`
- **Description:** Personal religious reflections are stored and chat text goes to Google without a notice; there is no deletion or export.
- **Root cause:** Product requirements not defined.
- **Evidence:** No such screens or links exist. The sign-in text promises encrypted storage, while verse notes are plain text in the browser.
- **User impact:** Religious belief is sensitive data under LGPD; legal review is advisable.
- **Recommended solution:** Add privacy notice, AI disclosure, deletion and export; correct the encryption statement.
- **Complexity:** Medium
- **Dependencies:** Decision D5; legal text
- **Regression risks:** Deletion must be irreversible only after confirmation
- **Acceptance criteria:** User can read the notice and delete the account and its data

### LDC-030 - SEO, sharing metadata and security headers are missing

- **Category:** SEO / security hardening
- **Severity:** LOW
- **Confidence:** High
- **Type:** Recommended improvement
- **Affected files:** `index.html`, `vercel.json`
- **Description:** There is no description, Open Graph, canonical, icon, robots or sitemap, and no security headers configured.
- **Root cause:** Not set up.
- **Evidence:** Tags are absent; the catch-all rule means unknown files such as `/robots.txt` would return the app page (observed in local preview).
- **User impact:** Poor link previews and search presence; less protection against injection.
- **Recommended solution:** Add metadata, icon, robots and headers; per-chapter URLs are optional.
- **Complexity:** Low
- **Dependencies:** LDC-017 for a strict content policy; public domain name
- **Regression risks:** An over-strict policy can block fonts or Supabase
- **Acceptance criteria:** Tags and headers present on a preview deployment

## Remediation Plan

| Batch | Findings | Benefit | Required tests |
|---|---|---|---|
| 0. Foundation | 032, 024 | Reliable build and a safety net | Clean install, build, first tests |
| 1. Stop data loss | 003, 005, 011, 012, 013, 014, 026 | User content is trustworthy | Failure injection, 60-message history, references |
| 2. Protect the AI | 001, 015 | No exposed key; controlled cost | Bundle scan, access and limit tests, cut stream |
| 3. Data model | 018, 002, 004, 008, 023 | Isolation, sync and smaller tokens | Two-user isolation, migration rehearsal |
| 4. Core experience | 006, 010, 007, 019, 020, 028, 029 | Navigation, recovery and accessibility | Verse table, keyboard, contrast, layouts |
| 5. Platform | 016, 017, 021, 022, 030 | Faster and safer delivery | Visual comparison, sizes, audit |
| 6. Product and cleanup | 009, 025, 027, 031 | Legal clarity and a finished product | Setup from README, control walkthrough |

**Key dependencies:** 018 comes before 002, 004 and conversation support in 005. 001 comes before 015. 017 comes before a strict content policy in 030. The licence decision in 009 should be made before splitting the data in 021. If you approve only critical and high findings, 018 must also be included in part, because 002 and 004 need new tables.

**Rollback:** work on a dedicated branch with one commit per batch, so each can be reverted. Database changes would only add tables or columns, be rehearsed in a test project and require a backup before production. Nothing would be pushed, merged, deployed or applied to production without separate approval.

### Manual actions

- Rotate the Gemini key if any build containing it was deployed or shared, and set usage limits in the Google console.
- Provide a Supabase test project; confirm production RLS and backups.
- Configure the recovery e-mail, redirect addresses and photo storage.

### Decisions needed

- **D1:** host the AI endpoint on Vercel (recommended, since it is already configured) or Supabase; and whether chat requires sign-in (recommended).
- **D2:** sync verse notes and highlights to the account (recommended) or keep them on the device per user.
- **D3:** confirm the NVI licence or choose another translation.
- **D4:** accept a darker gold for text in light mode.
- **D5:** approve privacy text and account-deletion rules.
- **D6:** implement or hide Notifications, Help, search, devotionals and Mission Control.

## Approval Gate

Remediation has not started. Choose: **A** all corrections; **B** critical and high only; **C** selected identifiers; **D** changes to the plan; **E** reject.
