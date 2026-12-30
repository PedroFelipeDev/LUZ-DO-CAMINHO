import { beforeEach, describe, expect, it, vi } from 'vitest';
import { computeStreak, localDate } from '../services/streak';
import { FakeSupabase, signInAs, USER_A, USER_B } from './support/fakeSupabase';

let db: FakeSupabase;
let api: typeof import('../services/api');
let marks: typeof import('../services/verseMarks');

beforeEach(async () => {
  db = new FakeSupabase();
  vi.stubGlobal('fetch', db.fetch);
  signInAs(USER_A);
  vi.resetModules();
  api = await import('../services/api');
  marks = await import('../services/verseMarks');
});

describe('notes (LDC-003)', () => {
  it('reports a failed read instead of returning an empty note', async () => {
    db.seed('notes', [{ user_id: USER_A, book_abbrev: 'jo', chapter_index: 2, text: 'original' }]);
    db.faults = [{ path: '/notes', method: 'GET', status: 400 }];
    await expect(api.getNote('jo', 2)).rejects.toBeTruthy();
    expect(db.rows('notes')[0].text).toBe('original');
  });

  it('saves, updates and removes one note per chapter', async () => {
    await api.saveNote('jo', 2, 'um');
    await api.saveNote('jo', 2, 'dois');
    expect(db.rows('notes').map((n) => n.text)).toEqual(['dois']);
    await api.saveNote('jo', 2, '  ');
    expect(db.rows('notes')).toEqual([]);
  });

  it('returns only the current user\'s notes', async () => {
    db.seed('notes', [{ user_id: USER_B, book_abbrev: 'jo', chapter_index: 2, text: 'de B' }]);
    expect(await api.getAllNotes()).toEqual([]);
  });
});

describe('chat history (LDC-005)', () => {
  it('returns the 50 most recent messages, oldest first', async () => {
    db.seed(
      'chat_messages',
      Array.from({ length: 60 }, (_, i) => ({
        user_id: USER_A,
        role: i % 2 ? 'model' : 'user',
        text: `m${i + 1}`,
        created_at: new Date(Date.UTC(2026, 0, 1, 0, i)).toISOString(),
      })),
    );
    const { messages } = (await api.getLatestConversation())!;
    expect(messages).toHaveLength(50);
    expect([messages[0].text, messages[49].text]).toEqual(['m11', 'm60']);
  });

  it('keeps a new conversation separate from the previous one', async () => {
    await api.saveChatExchange(null, 'antiga', 'resposta antiga');
    await new Promise((r) => setTimeout(r, 5));
    await api.saveChatExchange('c-2', 'nova', 'resposta nova');
    const latest = (await api.getLatestConversation())!;
    expect(latest.id).toBe('c-2');
    expect(latest.messages.map((m) => m.text)).toEqual(['nova', 'resposta nova']);
  });
});

describe('saved AI replies (LDC-002)', () => {
  it('keeps every reply of either kind', async () => {
    await api.saveReply('favorite', 'um');
    await api.saveReply('favorite', 'dois');
    await api.saveReply('note', 'três');
    expect((await api.getSavedReplies('favorite')).map((r) => r.text).sort()).toEqual(['dois', 'um']);
    expect((await api.getSavedReplies('note')).map((r) => r.text)).toEqual(['três']);
  });
});

describe('favourites saved with the old names of Job and Acts (LDC-011)', () => {
  it('are recognised and can be removed', async () => {
    db.seed('favorites', [{ user_id: USER_A, verse_ref: 'atos 2', text: 'x' }]);
    expect(await api.getFavoriteRefs()).toEqual(new Set(['Atos 2']));
    expect(await api.toggleFavorite('Atos 2', 'x')).toBe('removed');
    expect(db.rows('favorites')).toEqual([]);
  });
});

describe('reading streak (LDC-023)', () => {
  it('counts beyond 30 days', async () => {
    const day = (n: number) => localDate(new Date(Date.now() - n * 86_400_000));
    db.seed('reading_logs', Array.from({ length: 45 }, (_, i) => ({ user_id: USER_A, read_date: day(i) })));
    expect((await api.getProfileStats()).streakDays).toBe(45);
  });

  it('logs the local date once a day', async () => {
    await api.logReading();
    await api.logReading();
    expect(db.rows('reading_logs').map((r) => r.read_date)).toEqual([localDate()]);
  });

  it('uses the calendar day of the reader, not UTC', () => {
    expect(localDate(new Date(2026, 11, 28, 21, 30))).toBe('2026-12-28');
    expect(localDate(new Date(2026, 11, 28, 0, 10))).toBe('2026-12-28');
  });

  it.each([
    [['2026-03-01', '2026-02-28', '2026-02-27'], '2026-03-01', 3],
    [['2026-02-28', '2026-02-27'], '2026-03-01', 2],
    [['2026-02-27'], '2026-03-01', 0],
    [[], '2026-03-01', 0],
  ])('%j on %s is %i', (days, today, streak) => {
    expect(computeStreak(days, today)).toBe(streak);
  });
});

describe('verse notes and highlights (LDC-004)', () => {
  it('belong to the account, not the browser', async () => {
    await marks.saveVerseNote('jo-2-2', 'João 3:2', 'segredo de A');
    await marks.setHighlighted(['jo-2-2', 'jo-2-3'], true);
    expect(localStorage.getItem('user_verse_notes')).toBeNull();
    expect(await marks.getVerseNotes()).toEqual({ 'jo-2-2': { ref: 'João 3:2', text: 'segredo de A' } });

    signInAs(USER_B);
    vi.resetModules();
    const asB = await import('../services/verseMarks');
    expect(await asB.getVerseNotes()).toEqual({});
    expect(await asB.getHighlights()).toEqual({});
  });

  it('clears highlights and notes', async () => {
    await marks.setHighlighted(['jo-2-2', 'jo-2-3'], true);
    await marks.setHighlighted(['jo-2-2'], false);
    expect(await marks.getHighlights()).toEqual({ 'jo-2-3': true });
    await marks.saveVerseNote('jo-2-2', 'João 3:2', 'x');
    await marks.saveVerseNote('jo-2-2', 'João 3:2', ' ');
    expect(await marks.getVerseNotes()).toEqual({});
  });

  it('reads more than one page of rows', async () => {
    db.seed('highlights', Array.from({ length: 1500 }, (_, i) => ({ user_id: USER_A, verse_key: `sl-1-${i}` })));
    expect(Object.keys(await marks.getHighlights())).toHaveLength(1500);
  });

  it('claims browser data without losing either text, and keeps it if that fails (LDC-033)', async () => {
    await marks.saveVerseNote('jo-2-2', 'João 3:2', 'da conta');
    localStorage.setItem('user_verse_notes', JSON.stringify({
      'jo-2-2': { ref: 'João 3:2', text: 'local' },
      'gn-0-1': { ref: 'Gênesis 1:1', text: 'local 2' },
    }));
    localStorage.setItem('user_highlights', JSON.stringify({ 'gn-0-1': true }));
    expect(marks.countLocalMarks()).toBe(3);

    db.faults = [{ path: '/highlights', status: 400 }];
    await expect(marks.claimLocalMarks()).rejects.toBeTruthy();
    expect(marks.countLocalMarks()).toBe(3);

    db.faults = [];
    await marks.claimLocalMarks();
    expect(marks.countLocalMarks()).toBe(0);
    const notes = await marks.getVerseNotes();
    expect([notes['jo-2-2'].text, notes['gn-0-1'].text]).toEqual(['da conta\n\nlocal', 'local 2']);
  });
});

describe('journal lists (LDC-043)', () => {
  it('are complete beyond 1,000 items', async () => {
    db.seed('favorites', Array.from({ length: 1200 }, (_, i) => ({ user_id: USER_A, verse_ref: `Salmos ${i}`, text: 'x' })));
    db.seed('notes', Array.from({ length: 1200 }, (_, i) => ({ user_id: USER_A, book_abbrev: 'sl', chapter_index: i, text: 'x' })));
    expect(await api.getAllFavorites()).toHaveLength(1200);
    expect(await api.getAllNotes()).toHaveLength(1200);
  });
});

describe('honest results (LDC-013, LDC-014)', () => {
  it('says whether a favourite was added or removed', async () => {
    expect(await api.toggleFavorite('João 3', 'x')).toBe('added');
    expect(await api.toggleFavorite('João 3', 'x')).toBe('removed');
  });

  it('rejects writes when signed out', async () => {
    localStorage.clear();
    vi.resetModules();
    api = await import('../services/api');
    await expect(api.toggleFavorite('João 3', 'x')).rejects.toBeInstanceOf(api.NotSignedInError);
    await expect(api.saveNote('jo', 2, 'x')).rejects.toBeInstanceOf(api.NotSignedInError);
  });

  it('does not turn a server failure into an empty list', async () => {
    db.faults = [{ path: '/favorites', status: 400 }];
    await expect(api.getAllFavorites()).rejects.toBeTruthy();
    await expect(api.getProfileStats()).rejects.toBeTruthy();
  });
});
