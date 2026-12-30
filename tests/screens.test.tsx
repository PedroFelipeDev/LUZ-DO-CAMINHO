import { readFileSync } from 'node:fs';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeSupabase, signInAs, USER_A } from './support/fakeSupabase';

const text = (file: string) => JSON.parse(readFileSync(`public/bible/nbv/${file}.json`, 'utf8'));

let db: FakeSupabase;

const load = async <T,>(path: () => Promise<T>): Promise<T> => {
  vi.resetModules();
  return path();
};

beforeEach(() => {
  db = new FakeSupabase();
  db.files = { '/bible/nbv/gn.json': text('gn'), '/bible/nbv/jo.json': text('jo') };
  vi.stubGlobal('fetch', db.fetch);
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

/** Long press, then taps: the way a reader selects several verses. */
const longPress = async (el: HTMLElement) => {
  fireEvent.pointerDown(el);
  await new Promise((r) => setTimeout(r, 750));
  fireEvent.pointerUp(el);
  fireEvent.click(el, { detail: 1 });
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

  it('credits the text to readers without an account (LDC-009)', async () => {
    const { default: ReadingView } = await load(() => import('../components/ReadingView'));
    render(<ReadingView />);
    const credit = await screen.findByRole('link', { name: /Nova Bíblia Viva.*Biblica, Inc\./ });
    expect(credit.getAttribute('href')).toContain('creativecommons.org/licenses/by-sa/4.0');
  });

  it('offers a retry when the Bible cannot be loaded (LDC-014)', async () => {
    db.faults = [{ path: '/bible/', status: 500 }];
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

describe('reading interaction', () => {
  const openReader = async () => {
    const { default: ReadingView } = await load(() => import('../components/ReadingView'));
    render(<ReadingView />);
    await screen.findByRole('heading', { name: 'Gênesis 1' });
  };

  it('selects exactly one verse per long press, then toggles by click (LDC-010)', async () => {
    await openReader();
    await longPress(document.getElementById('verse-gn-0-3')!);
    expect(screen.getByRole('status').textContent).toBe('1 sel.');
    fireEvent.click(document.getElementById('verse-gn-0-4')!, { detail: 1 });
    expect(screen.getByRole('status').textContent).toBe('2 sel.');
  });

  it('does not select while scrolling', async () => {
    await openReader();
    const verse = document.getElementById('verse-gn-0-3')!;
    fireEvent.pointerDown(verse, { clientX: 10, clientY: 10 });
    fireEvent.pointerCancel(verse);
    await new Promise((r) => setTimeout(r, 750));
    expect(screen.queryByText(/sel\./)).toBeNull();
  });

  it('selects verses with the keyboard (LDC-019)', async () => {
    await openReader();
    screen.getByRole('button', { name: 'Selecionar versículo 1' }).focus();
    await userEvent.keyboard('{ArrowDown}{ArrowDown}{Enter}');
    expect(screen.getByRole('button', { name: 'Selecionar versículo 3' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('status').textContent).toBe('1 sel.');
  });

  it('opens the book picker as a dialog that closes with Escape and returns focus (LDC-019)', async () => {
    await openReader();
    const opener = screen.getByRole('button', { name: /Gênesis 1/ });
    await userEvent.click(opener);
    const dialog = screen.getByRole('dialog', { name: 'Selecionar Livro' });
    expect(dialog.contains(document.activeElement)).toBe(true);
    await userEvent.tab({ shift: true });
    expect(dialog.contains(document.activeElement)).toBe(true);
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(opener);
  });

  it('finds books typed without accents (LDC-028)', async () => {
    await openReader();
    await userEvent.click(screen.getByRole('button', { name: /Gênesis 1/ }));
    await userEvent.type(screen.getByRole('textbox', { name: 'Pesquisar livro' }), 'joao');
    expect(screen.getByRole('button', { name: 'João' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Gênesis' })).toBeNull();
  });

  it('gives every button a name (LDC-019)', async () => {
    await openReader();
    const unnamed = screen.getAllByRole('button').filter((b) => {
      const visible = b.cloneNode(true) as HTMLElement;
      visible.querySelectorAll('[aria-hidden]').forEach((n) => n.remove());
      return !b.getAttribute('aria-label') && !visible.textContent!.trim();
    });
    expect(unnamed.map((b) => b.outerHTML)).toEqual([]);
  });
});

describe('account data (LDC-025)', () => {
  const openSettings = async () => {
    const { default: DataSettings } = await load(() => import('../components/DataSettings'));
    const onDeleted = vi.fn();
    render(<DataSettings onDeleted={onDeleted} />);
    return onDeleted;
  };

  it('deletes only after the typed confirmation, photos first', async () => {
    signInAs(USER_A);
    const onDeleted = await openSettings();
    const { supabase } = await import('../services/supabase');
    const calls: string[] = [];
    vi.spyOn(supabase.storage, 'from').mockReturnValue({
      list: async () => ({ data: [{ name: 'f.jpg' }], error: null }),
      remove: async (paths: string[]) => (calls.push(...paths), { data: [], error: null }),
    } as any);
    vi.spyOn(supabase, 'rpc').mockImplementation(((name: string) => {
      calls.push(name);
      return Promise.resolve({ error: null });
    }) as any);

    await userEvent.click(screen.getByRole('button', { name: 'Excluir minha conta' }));
    const confirm = screen.getByRole('button', { name: 'Excluir' }) as HTMLButtonElement;
    expect(confirm.disabled).toBe(true);
    await userEvent.type(screen.getByLabelText(/Digite EXCLUIR/), 'EXCLUIR');
    await userEvent.click(confirm);
    await waitFor(() => expect(onDeleted).toHaveBeenCalled());
    expect(calls).toEqual([`${USER_A}/f.jpg`, 'delete_own_account']);
  });

  it('exports only the data of the signed-in user', async () => {
    signInAs(USER_A);
    db.seed('notes', [
      { user_id: USER_A, book_abbrev: 'gn', chapter_index: 0, text: 'minha' },
      { user_id: 'outro', book_abbrev: 'gn', chapter_index: 0, text: 'alheia' },
    ]);
    const { exportMyData } = await load(() => import('../services/account'));
    const { supabase } = await import('../services/supabase');
    vi.spyOn(supabase.auth, 'getUser').mockResolvedValue({
      data: { user: { email: 'a@example.test', created_at: 'x', user_metadata: {} } }, error: null,
    } as any);
    const data = await exportMyData();
    expect((data.notes as { text: string }[]).map((n) => n.text)).toEqual(['minha']);
    expect(Object.keys(data)).toEqual(expect.arrayContaining(['verse_notes', 'highlights', 'saved_replies', 'chat_messages']));
  });
});

describe('password recovery (LDC-007)', () => {
  it('requests a link without revealing whether the account exists', async () => {
    const { default: AuthView } = await load(() => import('../components/AuthView'));
    const { supabase } = await import('../services/supabase');
    const reset = vi.spyOn(supabase.auth, 'resetPasswordForEmail').mockResolvedValue({ data: {}, error: null });
    render(<AuthView />);
    await userEvent.click(screen.getByRole('button', { name: 'Esqueci minha senha' }));
    expect(screen.getByRole('alert').textContent).toContain('Digite seu e-mail');
    await userEvent.type(screen.getByLabelText('E-mail'), 'a@example.test');
    await userEvent.click(screen.getByRole('button', { name: 'Esqueci minha senha' }));
    expect(reset).toHaveBeenCalledWith('a@example.test', { redirectTo: window.location.origin });
    expect((await screen.findByRole('status')).textContent).toContain('Se este e-mail tiver uma conta');
  });

  it('checks and saves the new password', async () => {
    const { default: NewPasswordView } = await load(() => import('../components/NewPasswordView'));
    const { supabase } = await import('../services/supabase');
    const update = vi.spyOn(supabase.auth, 'updateUser').mockResolvedValue({ data: {}, error: null } as any);
    const onDone = vi.fn();
    render(<NewPasswordView onDone={onDone} />);
    await userEvent.type(screen.getByLabelText('Nova senha'), 'synthetic-1');
    await userEvent.type(screen.getByLabelText('Repita a nova senha'), 'synthetic-2');
    await userEvent.click(screen.getByRole('button', { name: 'Salvar nova senha' }));
    expect(screen.getByRole('alert').textContent).toContain('não são iguais');
    expect(update).not.toHaveBeenCalled();
    await userEvent.clear(screen.getByLabelText('Repita a nova senha'));
    await userEvent.type(screen.getByLabelText('Repita a nova senha'), 'synthetic-1');
    await userEvent.click(screen.getByRole('button', { name: 'Salvar nova senha' }));
    await waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(update).toHaveBeenCalledWith({ password: 'synthetic-1' });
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

  it('searches notes without needing accents (LDC-027)', async () => {
    signInAs(USER_A);
    db.seed('notes', [
      { user_id: USER_A, book_abbrev: 'jo', chapter_index: 2, text: 'oração da manhã' },
      { user_id: USER_A, book_abbrev: 'gn', chapter_index: 0, text: 'criação' },
    ]);
    const { default: JournalView } = await load(() => import('../components/JournalView'));
    render(<JournalView />);
    await screen.findByRole('button', { name: 'João 3' });
    await userEvent.click(screen.getByRole('button', { name: 'Pesquisar no diário' }));
    await userEvent.type(screen.getByRole('searchbox'), 'oracao');
    expect(screen.getByRole('button', { name: 'João 3' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Gênesis 1' })).toBeNull();
  });
});
