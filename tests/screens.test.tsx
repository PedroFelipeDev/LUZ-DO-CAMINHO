import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeSupabase, signInAs, USER_A } from './support/fakeSupabase';

const chapter = (book: string, n: number, size = 12) =>
  Array.from({ length: size }, (_, i) => `${book} ${n} texto ${i + 1}`);

const BIBLE = [
  { abbrev: 'gn', chapters: [chapter('gn', 1), chapter('gn', 2)] },
  { abbrev: 'jo', chapters: [chapter('jo', 1), chapter('jo', 2), chapter('jo', 3)] },
];

let db: FakeSupabase;

const load = async <T,>(path: () => Promise<T>): Promise<T> => {
  vi.resetModules();
  return path();
};

beforeEach(() => {
  db = new FakeSupabase();
  db.files = { '/bible.json': BIBLE };
  vi.stubGlobal('fetch', db.fetch);
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

/** Long press, then taps: the way a reader selects several verses. */
const longPress = async (el: HTMLElement) => {
  fireEvent.mouseDown(el);
  await new Promise((r) => setTimeout(r, 750));
  fireEvent.mouseUp(el);
};

describe('ReadingView', () => {
  it('opens a saved verse at its chapter and marks it (LDC-012)', async () => {
    localStorage.setItem('pending_nav_chapter', 'jo-2-10');
    const { default: ReadingView } = await load(() => import('../components/ReadingView'));
    render(<ReadingView />);
    expect(await screen.findByRole('heading', { name: 'João 3' })).toBeTruthy();
    expect(document.getElementById('verse-jo-2-10')!.className).toContain('bg-primary/20');
    expect(localStorage.getItem('pending_nav_chapter')).toBeNull();
  });

  it('offers a retry when the Bible cannot be loaded (LDC-014)', async () => {
    db.faults = [{ path: 'bible.json', status: 500 }];
    const { default: ReadingView } = await load(() => import('../components/ReadingView'));
    render(<ReadingView />);
    const retry = await screen.findByRole('button', { name: 'Tentar novamente' });
    db.faults = [];
    await userEvent.click(retry);
    expect(await screen.findByRole('heading', { name: 'Gênesis 1' })).toBeTruthy();
  });

  it('never opens an empty editor over a note it failed to read (LDC-003)', async () => {
    signInAs(USER_A);
    db.seed('notes', [{ user_id: USER_A, book_abbrev: 'gn', chapter_index: 0, text: 'original' }]);
    db.faults = [{ path: '/notes', method: 'GET', status: 400 }];
    const { default: ReadingView } = await load(() => import('../components/ReadingView'));
    render(<ReadingView />);
    await userEvent.click(await screen.findByRole('button', { name: /Anotar/ }));
    await waitFor(() => expect(window.alert).toHaveBeenCalledWith(expect.stringContaining('Nada foi alterado')));
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(db.rows('notes')[0].text).toBe('original');
  });

  it('asks for sign-in when bookmarking while signed out (LDC-013)', async () => {
    const { default: ReadingView } = await load(() => import('../components/ReadingView'));
    render(<ReadingView />);
    await screen.findByRole('heading', { name: 'Gênesis 1' });
    await userEvent.click(screen.getByText('bookmark_border'));
    await waitFor(() => expect(window.alert).toHaveBeenCalledWith(expect.stringContaining('estar logado')));
  });

  it('attaches a multi-verse note to the lowest verse (LDC-026)', async () => {
    signInAs(USER_A);
    const { default: ReadingView } = await load(() => import('../components/ReadingView'));
    render(<ReadingView />);
    await screen.findByRole('heading', { name: 'Gênesis 1' });
    await longPress(document.getElementById('verse-gn-0-10')!);
    fireEvent.click(document.getElementById('verse-gn-0-2')!);
    fireEvent.click(screen.getAllByText('Anotar')[0]);
    const editor = await screen.findByPlaceholderText(/versículo/);
    fireEvent.change(editor, { target: { value: 'minha nota' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    await waitFor(() => expect(document.querySelector('#verse-gn-0-2 .filled-icon')).toBeTruthy());
    expect(document.querySelector('#verse-gn-0-10 .filled-icon')).toBeNull();
  });
});

describe('JournalView', () => {
  it('shows an error with retry, not an empty diary, when loading fails (LDC-014)', async () => {
    signInAs(USER_A);
    db.faults = [{ path: '/notes', status: 400 }];
    const { default: JournalView } = await load(() => import('../components/JournalView'));
    render(<JournalView />);
    expect((await screen.findByRole('alert')).textContent).toContain('continuam salvos');
    expect(screen.queryByText('Seu diário está vazio')).toBeNull();
  });

  it('opens a saved verse at the exact passage (LDC-012)', async () => {
    signInAs(USER_A);
    db.seed('favorites', [{ user_id: USER_A, verse_ref: 'João 3:10', text: 'x' }]);
    const { default: JournalView } = await load(() => import('../components/JournalView'));
    const onNavigate = vi.fn();
    render(<JournalView onNavigate={onNavigate} />);
    await userEvent.click(screen.getByRole('button', { name: 'Salvos' }));
    await userEvent.click(await screen.findByText('João 3:10'));
    expect(localStorage.getItem('pending_nav_chapter')).toBe('jo-2-10');
    expect(onNavigate).toHaveBeenCalledWith('reading');
  });
});
