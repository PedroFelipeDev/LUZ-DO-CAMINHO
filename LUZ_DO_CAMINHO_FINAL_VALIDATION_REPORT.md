# Luz do Caminho - Final Validation Report

Date: 2026-12-28. Branch: `fix/audit-remediation`. Baseline: `main` at `04dfe8a`.

> A second audit on 2026-12-30 is reported at the end. It updates the counts, risks and observations below.

## Verdict: APPROVED WITH CONDITIONS

The code is ready for a preview deployment. It should not reach the public until the conditions below are met. Nothing was pushed, merged or deployed, and no production data was touched.

### Conditions before going public

1. **Replace the Gemini key.** Create a new key, set it in Vercel as `GEMINI_API_KEY`, delete the old key and the `VITE_GEMINI_API_KEY` variable. Any site already published with the old build exposes the old key.
2. **Update the database first.** Back up Supabase, then apply the five files in `supabase/migrations` in order, before the new code goes live. Without them, notes, saved replies, photos and the chat fail.
3. **Decide on the Bible text (LDC-009).** The wording matches the NVI. Confirm permission or choose another translation. The text is also in a public GitHub repository.
4. **Configure password recovery.** Add the site address to the redirect URLs in Supabase.
5. **Test a preview deployment** with a test account: sign-up, recovery e-mail, chat, photo, export and account deletion.
6. **Review the privacy notice** with legal advice and add a contact channel. Religious belief is sensitive data under LGPD.

## Condition before and after

| Measure | Before | After |
|---|---|---|
| Findings open | 32 | 1 blocked; 7 need confirmation in real services |
| Automated tests | 0 | 86, all passing |
| Known vulnerable packages | 38 (6 critical) | 0 |
| AI key in the browser code | Yes | No |
| Bible data to open a chapter (compressed) | 1,319 KB | 4 to 75 KB, depending on the book |
| App script at first load (compressed) | 222 KB, plus the Tailwind CDN script | 148 KB, plus 9 KB of styles |
| Chapters kept on the page | No limit (29 after 15 s) | 10 at most |
| Sign-in token with a photo | 24,770 characters | 453 characters |
| Lowest text contrast found | 1.47:1 | 4.5:1 or more in the scanned states |

Timings such as Lighthouse and Core Web Vitals were not measured, because the test browser ran in the background.

## Test results

| Check | Where | Result |
|---|---|---|
| Clean install, type check, tests, build | Fresh clone of the branch | PASS |
| Type check, tests, build | Project folder | PASS |
| Strict type check (not required by the project) | Isolated copy | PASS |
| Automated tests: data access 21, screens 18, database 14, chat endpoint 13, references 12, chat screen 4, Bible data 4 | Fresh clone | 86 of 86 PASS |
| `npm audit` | Fresh clone | PASS, 0 vulnerabilities |
| Search for secrets and the Tailwind CDN in the build | Fresh clone, sentinel values | PASS, none |
| Migrations run twice, isolation between users, daily limit, account deletion | In-process Postgres | PASS |
| Verse navigation, 5 passages | Browser | PASS |
| Reading across books, both directions | Browser | PASS, 0.5 px drift at most |
| Select, highlight, note, favourite, journal, chat, saved replies | Browser, synthetic backend | PASS |
| Account switch, wrong password, logout, recovery link, expired link, export, deletion | Browser, synthetic backend | PASS |
| Injected failures: chat history, invalid photo | Browser | PASS, clear message |
| 18 screen states at 5 sizes, light and dark: contrast, overflow, target size, button names | Browser scan | PASS, 90 of 90 |
| Content policy | Browser, rules from `vercel.json` | PASS, nothing blocked |

### Not tested

- The real Supabase project, real e-mails and real Gemini replies.
- A Vercel deployment and the CI run on GitHub.
- Physical phones, Safari, Firefox and screen readers.
- Lint: the project has none, and none was added.

## Findings

| Finding | Severity | Status | Title |
|---|---|---|---|
| LDC-001 | CRITICAL | FIXED | Gemini API key is shipped to every visitor |
| LDC-002 | HIGH | VALIDATED | Saving AI replies deletes or overwrites earlier saved replies |
| LDC-003 | HIGH | VALIDATED | A failed note read leads to the existing note being overwritten |
| LDC-004 | HIGH | VALIDATED | Verse notes and highlights stay on the device and leak between accounts |
| LDC-005 | HIGH | VALIDATED | Chat history loads the oldest 50 messages, not the latest |
| LDC-006 | HIGH | VALIDATED | Selecting a verse can open the wrong chapter |
| LDC-007 | HIGH | FIXED | There is no password recovery |
| LDC-008 | HIGH | FIXED | Profile photo is stored inside the authentication token |
| LDC-009 | HIGH | FIXED | Bible text appears to be the NVI, with no licence recorded |
| LDC-010 | MEDIUM | VALIDATED | Long press selects and immediately deselects a verse with a mouse |
| LDC-011 | MEDIUM | VALIDATED | Job and Acts are mislabelled, and Acts is listed in the Old Testament |
| LDC-012 | MEDIUM | VALIDATED | Saved verses do not open their passage |
| LDC-013 | MEDIUM | VALIDATED | Signed-out actions report false success or nothing |
| LDC-014 | MEDIUM | VALIDATED | Failures are hidden or shown as empty content |
| LDC-015 | MEDIUM | VALIDATED | Interrupted AI replies leave a stuck, unsaved message |
| LDC-016 | MEDIUM | VALIDATED | Dependencies have known vulnerabilities and include unused Firebase packages |
| LDC-017 | MEDIUM | VALIDATED | Tailwind is compiled in the browser from an external CDN |
| LDC-018 | MEDIUM | FIXED | Database schema is incomplete and has no migrations |
| LDC-019 | MEDIUM | VALIDATED | Core reading features cannot be used by keyboard or screen reader |
| LDC-020 | MEDIUM | VALIDATED | Yellow and grey text is too faint on light backgrounds |
| LDC-021 | MEDIUM | VALIDATED | The whole Bible is downloaded and parsed before the first verse |
| LDC-022 | MEDIUM | VALIDATED | Infinite reading keeps every chapter and queries favourites repeatedly |
| LDC-023 | MEDIUM | VALIDATED | Reading streak uses UTC and stops at 30 days |
| LDC-024 | MEDIUM | FIXED | No automated tests, lint or continuous integration |
| LDC-025 | MEDIUM | FIXED | Privacy: no account deletion, notice or export |
| LDC-026 | LOW | VALIDATED | Multi-verse notes attach to the wrong verse |
| LDC-027 | LOW | VALIDATED | Controls with no action |
| LDC-028 | LOW | VALIDATED | Book search requires exact accents |
| LDC-029 | LOW | VALIDATED | Desktop and landscape layout breaks out of the app column |
| LDC-030 | LOW | FIXED | SEO, sharing metadata and security headers are missing |
| LDC-031 | LOW | VALIDATED | Obsolete code and inaccurate documentation |
| LDC-032 | INFORMATIONAL | VALIDATED | Local environment issues |

Every finding was approved; none was rejected. Files, evidence and limits for each one are in `LUZ_DO_CAMINHO_REMEDIATION_TRACKER.md`.

## Behaviour changes to know about

- The chat requires an account and allows 50 questions a day per person. The limit is in migration 0002.
- Notes and highlights require an account. Those saved in a browser by the old version are offered to the reader, who adds them to the account or deletes them.
- The Notifications entry in the profile became Privacy, because no notification feature exists.
- Users can delete their account. This is immediate and cannot be undone.
- `supabase_schema.sql` was replaced by `supabase/migrations`, and `public/bible.json` by one file per book.

## Remaining risks

- **Old key:** it stays usable until it is deleted at Google. The local `dist` folder, which Git ignores, still holds an old build with a Google-format key.
- **Real database:** if it differs from the old schema file, a migration may stop. It stops with an error and removes no data; the backup covers the rest.
- **Lost content:** content already overwritten by the earlier defects cannot be restored.
- **External services:** fonts, icons and the assistant's picture still come from Google addresses.

## New observations, not changed

These were outside the approved scope:

- Saved AI replies show Markdown marks such as `**` as plain text in the Journal.
- The icon font downloads every icon, although the app uses few.

## Regression tests added

`tests/api.test.ts`, `tests/bible-data.test.ts`, `tests/chat-endpoint.test.ts`, `tests/chat-view.test.tsx`, `tests/migrations.test.ts`, `tests/references.test.ts`, `tests/screens.test.tsx`.

## Changed files

Run `git diff --stat 04dfe8a` on the branch for the full list. Work is in one commit per batch, except batches 5 and 6, which share one.

# Second audit

Date: 2026-12-30. Branch: `fix/second-audit`. Baseline: `main` at `29903da`.

**Verdict: APPROVED WITH CONDITIONS.** 14 new findings (1 high, 6 medium, 7 low), all corrected in the code. The branch is not published and migration `20261230000100_tighten_access.sql` is not applied to production.

| Finding | Severity | Status | Title |
|---|---|---|---|
| LDC-033 | HIGH | VALIDATED | Adding browser notes to the account deletes a note |
| LDC-034 | MEDIUM | VALIDATED | Closing the note editor discards unsaved text |
| LDC-035 | MEDIUM | VALIDATED | The e-mail being typed in the profile is erased when the session renews |
| LDC-036 | MEDIUM | VALIDATED | Sign-in messages appear in English or mislead |
| LDC-037 | MEDIUM | VALIDATED | The icon font downloads every icon |
| LDC-038 | LOW | VALIDATED | The theme is applied only by the reading screen |
| LDC-039 | LOW | VALIDATED | Text size and reading position are lost when changing tab |
| LDC-040 | MEDIUM | VALIDATED | Signed-out readers are told their diary is empty |
| LDC-041 | LOW | VALIDATED | The chat pulls the reader down while a reply arrives |
| LDC-042 | LOW | FIXED | The database grants more access than the app needs |
| LDC-043 | LOW | VALIDATED | Journal: items missing, badly shown or impossible to remove |
| LDC-044 | LOW | VALIDATED | The streak misses a day when the app stays open |
| LDC-045 | LOW | VALIDATED | The assistant's picture loads from another site |
| LDC-046 | MEDIUM | VALIDATED | Turning the phone or changing the text size loses the place |

| Check | Result |
|---|---|
| Fresh clone: clean install, type check, 104 tests, build, `npm audit` | PASS, 104 of 104, 0 vulnerabilities, no key in the build |
| New tests against the old code | They fail, as they should |
| Six screens, light and dark, at 320, 390, 844x390 and desktop: contrast, overflow, target size | PASS, 48 of 48 states |
| Reading position, notes, journal, chat, signed-out screens | PASS, browser with a synthetic backend |
| Production, read only: Vercel errors in 7 days | None |
| Production, read only: Supabase | Row level security on in every table; logs show chat, saved replies, photo upload and account deletion working |

Not tested: physical phones, Safari, Firefox, screen readers, real recovery e-mails.

## Follow-up on the same day

- LDC-009: the NVI text was replaced by the Biblica Open Nova Bíblia Viva (CC BY-SA 4.0), with credit.
- Leaked passwords are refused at sign-up and when changing the password; sign-up asks for consent; the privacy notice is more complete.
- 108 automated tests pass.

## Still open

- Contact address: set `CONTACT_EMAIL` in Vercel. The notice still deserves a legal review.
- E-mails use the shared Supabase sender, which has low limits. An own sender needs an account in an e-mail service.
- The NVI text remains in the history of the public repository.
- A question counts towards the daily limit even if Gemini fails, and the limit resets at midnight UTC. Kept as is.

# Security and privacy audit

Date: 2026-12-30. Branch: `fix/security-audit`. Baseline: `main` at `dcdbff0`.

**Verdict: APPROVED WITH CONDITIONS.** 6 findings (2 high, 2 medium, 2 low), all corrected in the code. Published on 2026-12-30 (merge `2b0d02b`), after migration `20261230000200_usage_limits_and_consent.sql` was applied to production.

| Finding | Severity | Status | Title |
|---|---|---|---|
| LDC-047 | HIGH | FIXED | The AI endpoint can be used to run up costs |
| LDC-048 | MEDIUM | FIXED | One account can fill the database and the photo storage |
| LDC-049 | HIGH | FIXED | Consent is not recorded and the privacy notice is incomplete |
| LDC-050 | LOW | FIXED | New database tables are open by default |
| LDC-051 | MEDIUM | VALIDATED | The bottom navigation hides the contact address in the privacy notice |
| LDC-052 | LOW | FIXED | New passwords can have six characters |

| Check | Result |
|---|---|
| Type check, 134 tests, build | PASS |
| `npm audit`, secrets in the Git history and in the build | None found |
| Production, read only: methods, fake token, hidden files, visitor access to every personal table | All refused |
| Production, read only: row level security, functions, storage policies | As intended |
| Privacy notice, sign-up and consent at 390x844 | PASS, browser with a synthetic backend |

| Production after the release: permissions, triggers and storage rules in the database | As intended; no row lost |
| Production after the release: fake token, request from another site, new browser policy, sign-up and notice | PASS |
| GitHub: Dependabot security updates, `main` protected (pull request and `verify` required) | On |

Not tested: real Gemini with the new limits, and consent with a real account.

## Depends on the owner

- Gemini billing must be active: on unpaid quota Google may use and read the conversations.
- Minimum password length and CAPTCHA in Supabase (the app needs changes before CAPTCHA is turned on).
- Vercel firewall rule for `/api/chat`, 60 requests a minute per IP address: the connected account may not create it.
- Contracts with ANPD clauses and legal review: see `docs/PRIVACY_OPERATIONS.md`.
