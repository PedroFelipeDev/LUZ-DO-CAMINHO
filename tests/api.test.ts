import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeSupabase, signInAs, USER_A, USER_B } from './support/fakeSupabase';

let db: FakeSupabase;
let api: typeof import('../services/api');

beforeEach(async () => {
  db = new FakeSupabase();
  vi.stubGlobal('fetch', db.fetch);
  signInAs(USER_A);
  vi.resetModules();
  api = await import('../services/api');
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
    const history = await api.getChatHistory();
    expect(history).toHaveLength(50);
    expect([history[0].text, history[49].text]).toEqual(['m11', 'm60']);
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
