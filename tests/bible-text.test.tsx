import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { parseChapter } from '../services/bibleText';
import { COPYRIGHT, syntheticChapters } from './support/bibleChapters';
import { FakeSupabase, signInAs, USER_A } from './support/fakeSupabase';

const v = (n: number) => `<span class="yv-v" v="${n}"></span><span class="yv-vlbl">${n}</span>`;
const note = (text: string) => `<span class="yv-n f"><span class="fr">3.1 </span><span class="ft">${text}</span></span>`;

describe('chapter text (LDC-009)', () => {
  it('separates titles, verses, poetry lines and notes', () => {
    const verses = parseChapter(
      `<div><div class="cl yv-h">Salmo 3</div><div class="cl yv-h">Salmo 3${note('Do rótulo.')}</div><div class="d">Título do salmo.</div>` +
      `<div class="q1">${v(1)} <span class="nd">Nome</span>, primeira linha</div><div class="q2">segunda${note('Ou  outra.')} linha.</div>` +
      `<div class="s1 yv-h">Outro título</div><div class="p">${v(2)}Dois. ${v(3)}Três.</div></div>`);
    expect(verses.map((x) => x.text)).toEqual(['Nome, primeira linha segunda linha.', 'Dois.', 'Três.']);
    expect(verses.map((x) => x.headings.length)).toEqual([2, 1, 0]);
    expect(verses[0].headings[0]).toEqual([{ text: 'Salmo 3' }, { note: 'Do rótulo.' }]);
    expect(verses[0].pieces).toEqual([
      { text: 'Nome', style: 'name' }, { text: ', primeira linha' }, { lineBreak: true },
      { text: 'segunda' }, { note: 'Ou outra.' }, { text: ' linha.' },
    ]);
  });

  it('keeps a title in the middle of a verse, and the place of a number that is missing', () => {
    const verses = parseChapter(
      `<div><div class="p">${v(1)}Um</div><div class="s1 yv-h">Meio</div><div class="p">continua.</div><div class="p">${v(3)}Três.</div></div>`);
    expect(verses.map((x) => x.text)).toEqual(['Um continua.', '', 'Três.']);
    expect(verses[0].pieces[1]).toEqual({ heading: [{ text: 'Meio' }] });
  });

  it('treats markup in the text as harmless', () => {
    const verses = parseChapter(`<div><div class="p">${v(1)}a<img src=x onerror="alert(1)">b</div></div>`);
    expect(verses[0].pieces).toEqual([{ text: 'a' }, { text: 'b' }]);
  });
});

describe('GET /api/bible', () => {
  let calls: { url: string; key: string | null }[];
  let text: () => Response;
  const cache = { headers: { 'cache-control': 'public, max-age=3600', age: '600' } };
  const ask = async (passage: string) => (await import('../api/bible')).GET(new Request(`http://localhost/api/bible?passage=${passage}`));

  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv('YOUVERSION_APP_KEY', 'synthetic-key');
    vi.spyOn(console, 'error').mockImplementation(() => {});
    calls = [];
    text = () => Response.json({ content: '<div></div>' }, cache);
    vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
      calls.push({ url, key: new Headers(init.headers).get('x-yvp-app-key') });
      return url.includes('/passages/') ? text() : Response.json({ copyright: COPYRIGHT }, { headers: { 'cache-control': 'public, max-age=86400' } });
    });
  });

  it('returns the text with its notice, for no longer than the publisher allows', async () => {
    const response = await ask('JHN.3');
    expect(await response.json()).toEqual({ html: '<div></div>', copyright: COPYRIGHT });
    expect(response.headers.get('cache-control')).toBe('public, max-age=3000, s-maxage=3000');
    expect(calls.map((c) => c.key)).toEqual(['synthetic-key', 'synthetic-key']);
    expect(JSON.stringify([...response.headers])).not.toContain('synthetic-key');
  });

  it.each(['', 'JHN', 'JHN.0', 'JHN.3.16', '../licenses', 'jhn.3', 'JHN.3?x=1'])('refuses "%s" without calling the service', async (p) => {
    expect((await ask(encodeURIComponent(p))).status).toBe(400);
    expect(calls).toEqual([]);
  });

  it.each([
    ['refused', () => Response.json({ message: 'Forbidden' }, { status: 403 }), 503],
    ['limited, in plain text', () => new Response('Rate limit exceeded.', { status: 429 }), 503],
    ['missing', () => new Response('{}', { status: 404 }), 404],
    ['empty', () => Response.json({ content: '' }, cache), 503],
  ])('reports a passage that is %s, and never lets the failure be cached', async (_, reply, status) => {
    text = reply;
    const response = await ask('JHN.3');
    expect(response.status).toBe(status);
    expect(response.headers.get('cache-control')).toBe('no-store');
  });

  it('asks for the notice only once, and stops asking while the allowance is spent', async () => {
    const normal = text;
    await ask('JHN.3');
    await ask('JHN.4');
    expect(calls).toHaveLength(3);
    text = () => new Response('Rate limit exceeded.', { status: 429, headers: { 'retry-after': '300' } });
    expect((await ask('JHN.5')).status).toBe(503);
    text = normal;
    expect((await ask('JHN.5')).status).toBe(503);
    expect(calls).toHaveLength(4);
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 301_000 });
    expect((await ask('JHN.5')).status).toBe(200);
    vi.useRealTimers();
  });

  it('does not cache text the publisher marks as not reusable', async () => {
    text = () => Response.json({ content: '<div></div>' }, { headers: { 'cache-control': 'private, no-cache' } });
    expect((await ask('JHN.3')).headers.get('cache-control')).toBe('no-store');
  });
});

describe('reading the NVI under its licence', () => {
  let db: FakeSupabase;
  /** Reports the edge of the page the way the browser does. */
  let reach: (edge: 'top' | 'bottom') => Promise<void>;

  beforeEach(() => {
    vi.resetModules();
    db = new FakeSupabase();
    db.files = syntheticChapters('gn', 'jo');
    db.files['/api/bible?passage=JHN.3'] = {
      html: `<div><div class="s1 yv-h">Título</div><div class="p">${v(1)}Um${note('Explicação.')}.</div></div>`, copyright: COPYRIGHT,
    };
    vi.stubGlobal('fetch', db.fetch);
    const observers: { targets: Element[]; report: IntersectionObserverCallback }[] = [];
    vi.stubGlobal('IntersectionObserver', class {
      entry: (typeof observers)[number];
      constructor(report: IntersectionObserverCallback) { observers.push(this.entry = { targets: [], report }); }
      observe(el: Element) { this.entry.targets.push(el); }
      disconnect() { this.entry.targets = []; }
    });
    reach = async (edge) => {
      const main = screen.getByRole('main');
      const target = edge === 'bottom' ? main.lastElementChild! : main.querySelector('h1')!.nextElementSibling!;
      const observer = observers.find((o) => o.targets.includes(target))!;
      await act(async () => observer.report([{ target, isIntersecting: true } as any], null as any));
      await act(async () => new Promise((r) => setTimeout(r, 20)));
    };
  });

  const open = async (at: string, title: string) => {
    localStorage.setItem('pending_nav_chapter', at);
    const { default: ReadingView } = await import('../components/ReadingView');
    render(<ReadingView />);
    await screen.findByRole('heading', { name: title });
  };
  const chapters = () => screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent);
  const scrollTo = (top: number) => {
    const main = screen.getByRole('main');
    main.scrollTop = top;
    fireEvent.scroll(main);
  };

  it('shows the notice, the link to Biblica, the titles and the footnotes', async () => {
    await open('jo-2', 'João 3');
    expect(screen.getByText(COPYRIGHT)).toBeTruthy();
    expect(screen.getByRole('link', { name: /Biblica/ }).getAttribute('href')).toBe('https://www.biblica.com/');
    expect(screen.getByRole('heading', { name: 'Título' })).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Ver nota de rodapé' }));
    expect(screen.getByRole('dialog', { name: 'Nota de João 3:1' }).textContent).toContain('Explicação.');
    expect(screen.queryByText(/sel\./)).toBeNull();
  });

  it('never shows more than two chapters, and only replaces one after the reader scrolls', async () => {
    await open('gn-4', 'Gênesis 5');
    await reach('top');
    expect(chapters()).toEqual(['Gênesis 4', 'Gênesis 5']);
    await reach('bottom');
    expect(chapters()).toEqual(['Gênesis 4', 'Gênesis 5']);
    scrollTo(500);
    await screen.findByRole('heading', { name: 'Gênesis 6' });
    expect(chapters()).toEqual(['Gênesis 5', 'Gênesis 6']);
    await reach('top');
    expect(chapters()).toEqual(['Gênesis 5', 'Gênesis 6']);
    scrollTo(100);
    await waitFor(() => expect(chapters()).toEqual(['Gênesis 4', 'Gênesis 5']));
  });

  it('keeps a chapter that is still on screen, and offers a button to go on', async () => {
    await open('gn-4', 'Gênesis 5');
    await reach('top');
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({ top: 0, bottom: 500 } as DOMRect);
    await reach('bottom');
    scrollTo(500);
    await act(async () => new Promise((r) => setTimeout(r, 20)));
    expect(chapters()).toEqual(['Gênesis 4', 'Gênesis 5']);
    await userEvent.click(screen.getByRole('button', { name: 'Ir para Gênesis 6' }));
    await waitFor(() => expect(chapters()).toEqual(['Gênesis 6']));
  });

  it('saves the reference of a passage and not its text', async () => {
    signInAs(USER_A);
    await open('gn-0', 'Gênesis 1');
    await userEvent.click(screen.getByRole('button', { name: 'Favoritar' }));
    await waitFor(() => expect(db.rows('favorites')).toMatchObject([{ verse_ref: 'Gênesis 1', text: '' }]));
  });
});
