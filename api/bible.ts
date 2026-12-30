/**
 * One chapter of the NVI (Biblica) from the YouVersion Platform.
 * The key stays on the server. The licence forbids keeping a copy of the text, so nothing is stored
 * here and responses may be cached only for the time YouVersion's own headers allow.
 */

const API = 'https://api.youversion.com/v1/bibles';
/** Nova Versão Internacional 2011. The verse numbers in services/bibleIndex.json belong to this edition. */
const EDITION = 4360;
const TIMEOUT_MS = 10_000;
/** Used when a refusal for too many requests does not say how long to wait. */
const PAUSE_S = 60;

const fail = (status: number, code: string) =>
  Response.json({ error: code }, { status, headers: { 'cache-control': 'no-store' } });

/** Seconds a response may still be reused; 0 when it may not. */
const freshFor = (headers: Headers): number => {
  const rules = headers.get('cache-control') ?? '';
  if (/no-store|no-cache|private/.test(rules)) return 0;
  return Math.max(0, Number(rules.match(/max-age=(\d+)/)?.[1] ?? 0) - Number(headers.get('age') ?? 0));
};

/** YouVersion's allowance is shared by every reader: once it is spent, asking again before the time it gives only prolongs the wait. */
let pausedUntil = 0;
const ask = async (path: string, key: string): Promise<Response> => {
  if (Date.now() < pausedUntil) return new Response(null, { status: 429 });
  const response = await fetch(`${API}/${EDITION}${path}`, { headers: { 'x-yvp-app-key': key }, signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (response.status === 429) pausedUntil = Date.now() + (Number(response.headers.get('retry-after')) || PAUSE_S) * 1000;
  return response;
};

/** The notice, kept in memory only while YouVersion allows, to spend half the requests. */
let notice = { copyright: '', until: 0 };
const loadNotice = async (key: string): Promise<string> => {
  if (Date.now() < notice.until) return notice.copyright;
  const response = await ask('', key);
  if (!response.ok) throw new Error(`Notice unavailable (${response.status})`);
  const { copyright } = await response.json();
  notice = { copyright: copyright ?? '', until: Date.now() + freshFor(response.headers) * 1000 };
  return notice.copyright;
};

export async function GET(request: Request): Promise<Response> {
  const key = process.env.YOUVERSION_APP_KEY;
  if (!key) {
    console.error('Bible endpoint is missing YOUVERSION_APP_KEY');
    return fail(503, 'not_configured');
  }
  const passage = new URL(request.url).searchParams.get('passage') ?? '';
  if (!/^[A-Z1-3][A-Z]{2}\.[1-9]\d{0,2}$/.test(passage)) return fail(400, 'invalid_passage');

  try {
    const [text, copyright] = await Promise.all([
      ask(`/passages/${passage}?format=html&include_headings=true&include_notes=true`, key),
      loadNotice(key),
    ]);
    if (text.status === 404) return fail(404, 'not_found');
    if (!text.ok) {
      console.error('YouVersion request failed', text.status);
      return fail(503, 'unavailable');
    }
    const { content } = await text.json();
    // The text may never appear without its notice
    if (!content || !copyright) return fail(503, 'unavailable');

    const seconds = freshFor(text.headers);
    return Response.json(
      { html: content, copyright },
      { headers: { 'cache-control': seconds > 0 ? `public, max-age=${seconds}, s-maxage=${seconds}` : 'no-store' } },
    );
  } catch (error) {
    console.error('Bible endpoint failed', error instanceof Error ? error.message : 'unknown');
    return fail(503, 'unavailable');
  }
}
