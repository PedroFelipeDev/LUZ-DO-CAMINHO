# Privacy operations

Working notes for the owner. Not legal advice: have a lawyer review them. Rules checked on 2026-12-30.

## Record of processing (LGPD, article 37)

| Data | Purpose | Legal basis | Where | Kept |
|---|---|---|---|---|
| Name, e-mail, photo, password hash | Account | Consent | Supabase (us-east-1) | Until the account is deleted |
| Notes, highlights, saved items, reading days (may reveal faith: sensitive) | Reader's own journal | Specific consent, article 11, I | Supabase | Until deleted by the reader |
| Chat messages (may be sensitive) | AI answers and history | Specific consent, article 11, I | Supabase; Google Gemini to answer | Until the account is deleted; at Google, per its terms |
| Questions per day | Prevent abuse | To be confirmed by a lawyer | Supabase | About 30 days |
| Accepted notice version and date | Proof of consent | To be confirmed by a lawyer | Supabase | Until the account is deleted |
| IP address and technical logs | Operation and security | To be confirmed by a lawyer | Supabase, Vercel, Google Fonts | Per each service |
| Account e-mails | Confirmation and recovery | Consent | Resend | Per the service |

## Contracts and settings to keep

- **Gemini:** use a project with active billing. On unpaid quota Google may use the content to improve its products and people may read it. Its terms also require users to be 18 or older ([terms](https://ai.google.dev/gemini-api/terms)).
- **International transfers:** keep the data processing agreements of Supabase, Vercel, Google and Resend, and check that they include the ANPD standard clauses ([Resolution 19/2024](https://www.in.gov.br/en/web/dou/-/resolucao-cd/anpd-n-19-de-23-de-agosto-de-2024-580095396)). A reader may ask for the clauses; the deadline is 15 days.
- **Small agent rules:** [Resolution 2/2022](https://www.normasbrasil.com.br/norma/resolucao-2-2022_426801.html) waives the data protection officer but not the contact channel. It does not apply to high-risk processing, which needs one general criterion (large scale, or significant effect on rights) and one specific criterion (such as sensitive data or new technology). The specific one is met here; a lawyer should judge the general one.

## Requests from readers

1. Answer from the address in the privacy notice. Confirm identity by asking the person to write from the e-mail of the account; never ask for documents by default.
2. Access and portability: Profile, Settings, "Baixar meus dados". Deletion: "Excluir minha conta".
3. If the person cannot sign in, help them recover the password first. Note the date and the outcome.

## Incident plan

1. **Contain.** Rotate the exposed key (Gemini in Google AI Studio, Supabase keys in the project settings), update Vercel and publish again. If accounts are affected, end sessions in Supabase.
2. **Preserve.** Save Supabase and Vercel logs before they expire. Write down when it was discovered.
3. **Assess.** Which data, how many people, what harm. Leaked notes or chats may reveal faith, so assume relevant risk.
4. **Notify.** If there may be relevant risk or harm, tell the ANPD and the affected people within three business days of knowing that personal data was affected ([Resolution 15/2024](https://www.normasbrasil.com.br/norma/resolucao-15-2024_458235.html)). Small agents have double, but do not rely on it.
5. **Record.** Keep a record of every incident for at least five years, even those not notified.

## When the notice changes

Update the text in `components/InfoDialogs.tsx` and `PRIVACY_VERSION` in `services/consent.ts`. Everyone is asked to accept again.
