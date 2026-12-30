import { readFileSync } from 'node:fs';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeSupabase, signInAs, USER_A } from './support/fakeSupabase';

let db: FakeSupabase;

beforeEach(() => {
  vi.resetModules();
  db = new FakeSupabase();
  for (const book of ['gn', 'jo']) {
    db.files[`/bible/nbv/${book}.json`] = JSON.parse(readFileSync(`public/bible/nbv/${book}.json`, 'utf8'));
  }
  vi.stubGlobal('fetch', db.fetch);
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

const openReader = async (chapter = 'Gênesis 1') => {
  const { default: ReadingView } = await import('../components/ReadingView');
  const view = render(<ReadingView />);
  await screen.findByRole('heading', { name: chapter });
  return view;
};

const openJournal = async () => {
  const { default: JournalView } = await import('../components/JournalView');
  const onNavigate = vi.fn();
  render(<JournalView onNavigate={onNavigate} />);
  return onNavigate;
};

describe('note editor (LDC-034)', () => {
  it('asks before discarding unsaved text, and closes freely when nothing changed', async () => {
    signInAs(USER_A);
    db.seed('notes', [{ user_id: USER_A, book_abbrev: 'gn', chapter_index: 0, text: 'original' }]);
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    await openReader();
    await userEvent.click(screen.getByRole('button', { name: /Anotar/ }));
    const editor = await screen.findByRole('textbox', { name: 'Texto da anotação' });
    await userEvent.type(editor, ' e mais');
    await userEvent.keyboard('{Escape}');
    expect(confirm).toHaveBeenCalledTimes(1);
    expect((screen.getByRole('textbox') as HTMLTextAreaElement).value).toBe('original e mais');

    await userEvent.clear(editor);
    await userEvent.type(editor, 'original');
    await userEvent.keyboard('{Escape}');
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('textbox')).toBeNull();
  });
});

describe('reading preferences (LDC-039)', () => {
  it('keeps the text size when the screen reopens', async () => {
    const { unmount } = await openReader();
    await userEvent.click(screen.getByRole('button', { name: 'Tamanho do texto: normal' }));
    unmount();
    await openReader();
    expect(screen.getByRole('button', { name: 'Tamanho do texto: grande' })).toBeTruthy();
  });

  it('reopens at the last verse without marking it as a search result', async () => {
    localStorage.setItem('last_read_chapter', 'jo-2-16');
    await openReader('João 3');
    expect(screen.getByRole('button', { name: /João 3:16/ })).toBeTruthy();
    expect(document.getElementById('verse-jo-2-16')!.className).not.toContain('bg-primary/20');
    expect(localStorage.getItem('last_read_chapter')).toBe('jo-2-16');
  });
});

it('counts a new day when the app stayed open overnight (LDC-044)', async () => {
  signInAs(USER_A);
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 30, 22) });
  try {
    signInAs(USER_A);
    await openReader();
    await waitFor(() => expect(db.rows('reading_logs')).toHaveLength(1));
    vi.setSystemTime(new Date(2026, 11, 31, 7));
    signInAs(USER_A);
    fireEvent(document, new Event('visibilitychange'));
    await waitFor(() => expect(db.rows('reading_logs').map((r) => r.read_date)).toEqual(['2026-12-30', '2026-12-31']));
  } finally {
    vi.useRealTimers();
  }
});

describe('theme (LDC-038)', () => {
  it('is applied without opening the reader, and follows the saved choice', async () => {
    const { applySavedTheme, saveTheme } = await import('../services/theme');
    saveTheme(true);
    document.documentElement.className = 'light';
    applySavedTheme();
    expect(document.documentElement.className).toBe('dark');
    saveTheme(false);
    expect(document.documentElement.className).toBe('light');
  });
});

describe('profile (LDC-035)', () => {
  it('keeps the address being typed when the session is renewed', async () => {
    signInAs(USER_A);
    const { default: ProfileView } = await import('../components/ProfileView');
    const { supabase } = await import('../services/supabase');
    let notify: (event: string, session: unknown) => void = () => {};
    vi.spyOn(supabase.auth, 'onAuthStateChange').mockImplementation(((cb: typeof notify) => {
      notify = cb;
      return { data: { subscription: { unsubscribe() {} } } };
    }) as any);
    render(<ProfileView />);
    await userEvent.click(await screen.findByRole('button', { name: /Configurações/ }));
    const field = screen.getByLabelText('Endereço de E-mail') as HTMLInputElement;
    await userEvent.clear(field);
    await userEvent.type(field, 'novo@example.test');
    const { data } = await supabase.auth.getSession();
    await act(async () => notify('SIGNED_IN', { ...data.session, user: { ...data.session!.user } }));
    expect(field.value).toBe('novo@example.test');
  });
});

describe('sign-in messages (LDC-036)', () => {
  it.each([
    [{ code: 'email_not_confirmed', message: 'Email not confirmed' }, /Confirme seu e-mail/],
    [{ code: 'same_password', message: 'New password should be different' }, /diferente da atual/],
    [{ name: 'AuthRetryableFetchError', message: 'Failed to fetch' }, /internet/],
    [{ code: 'something_new', message: 'English text' }, /^alternativa$/],
    [undefined, /^alternativa$/],
  ])('%j is explained in Portuguese', async (error, expected) => {
    const { authErrorMessage } = await import('../services/authErrors');
    expect(authErrorMessage(error, 'alternativa')).toMatch(expected);
  });
});

describe('journal (LDC-040, LDC-043)', () => {
  it('invites signed-out readers to sign in instead of calling the diary empty', async () => {
    const onNavigate = await openJournal();
    await userEvent.click(await screen.findByRole('button', { name: 'Entrar' }));
    expect(onNavigate).toHaveBeenCalledWith('profile');
    expect(screen.queryByText('Seu diário está vazio')).toBeNull();
  });

  it('removes one saved passage after confirmation, without opening it', async () => {
    signInAs(USER_A);
    db.seed('favorites', [
      { user_id: USER_A, verse_ref: 'João 3:10', text: 'x' },
      { user_id: USER_A, verse_ref: 'João 4', text: 'y' },
    ]);
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValue(true);
    const onNavigate = await openJournal();
    await userEvent.click(screen.getByRole('button', { name: 'Salvos' }));
    const remove = await screen.findByRole('button', { name: 'Remover João 3:10 dos salvos' });
    await userEvent.click(remove);
    expect(db.rows('favorites')).toHaveLength(2);
    await userEvent.click(remove);
    await waitFor(() => expect(db.rows('favorites').map((f) => f.verse_ref)).toEqual(['João 4']));
    expect(screen.queryByText('João 3:10')).toBeNull();
    expect(confirm).toHaveBeenCalledTimes(2);
    expect(onNavigate).not.toHaveBeenCalled();
  });

  it('formats saved replies, and removes those of older versions too', async () => {
    signInAs(USER_A);
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    db.seed('saved_replies', [{ user_id: USER_A, kind: 'note', text: '**Graça** é favor' }]);
    db.seed('notes', [{ user_id: USER_A, book_abbrev: 'Chat', chapter_index: 0, text: 'resposta antiga' }]);
    await openJournal();
    expect((await screen.findByText('Graça')).tagName).toBe('STRONG');
    await userEvent.click(screen.getAllByRole('button', { name: 'Remover' })[1]);
    await waitFor(() => expect(db.rows('notes')).toEqual([]));
    expect(db.rows('saved_replies')).toHaveLength(1);
  });
});

it('stops following the reply when the reader scrolls up (LDC-041)', async () => {
  signInAs(USER_A);
  let push: (text: string, end?: boolean) => void = () => {};
  const body = new ReadableStream({
    start(controller) {
      push = (text, end) => {
        const finishReason = end ? 'STOP' : undefined;
        controller.enqueue(new TextEncoder().encode(
          `data: ${JSON.stringify({ candidates: [{ content: { parts: [{ text }] }, finishReason }] })}\n\n`));
        if (end) controller.close();
      };
    },
  });
  vi.stubGlobal('fetch', async (url: RequestInfo | URL, init?: RequestInit) =>
    String(url) === '/api/chat' ? new Response(body) : db.fetch(url, init));
  const follow = vi.spyOn(Element.prototype, 'scrollIntoView').mockImplementation(() => {});
  const { default: ChatView } = await import('../components/ChatView');
  render(<ChatView onNavigate={() => {}} />);
  await waitFor(() => expect(screen.getByText('O que é graça?').closest('button')!.disabled).toBe(false));
  await userEvent.click(screen.getByText('O que é graça?'));
  push('um ');
  await screen.findByText('um');

  const area = screen.getByRole('main');
  Object.defineProperties(area, { scrollHeight: { value: 2000 }, clientHeight: { value: 500 } });
  area.scrollTop = 1500;
  fireEvent.scroll(area);
  area.scrollTop = 900;
  fireEvent.scroll(area);
  follow.mockClear();
  push('dois', true);
  await screen.findByText('um dois');
  expect(follow).not.toHaveBeenCalled();
});

describe('creating an account', () => {
  // SHA-1 of "password" is 5BAA6 1E4C9B93F3F0682250B6CF8331B7EE68FD8
  const LEAKED = '1E4C9B93F3F0682250B6CF8331B7EE68FD8';

  it('recognises leaked passwords from the hash prefix alone, and never blocks when offline', async () => {
    const { isLeakedPassword } = await import('../services/passwordCheck');
    const request = vi.spyOn(globalThis, 'fetch');
    request.mockResolvedValueOnce(new Response(`0000000000000000000000000000000000A:3\r\n${LEAKED}:42`));
    expect(await isLeakedPassword('password')).toBe(true);
    expect(request.mock.calls[0][0]).toBe('https://api.pwnedpasswords.com/range/5BAA6');
    request.mockResolvedValueOnce(new Response(`${LEAKED}:0`));
    expect(await isLeakedPassword('password')).toBe(false);
    request.mockRejectedValueOnce(new Error('offline'));
    expect(await isLeakedPassword('password')).toBe(false);
  });

  it('asks for consent, and refuses a leaked password', async () => {
    const { default: AuthView } = await import('../components/AuthView');
    const { supabase } = await import('../services/supabase');
    const signUp = vi.spyOn(supabase.auth, 'signUp').mockResolvedValue({ data: { user: null, session: null }, error: null } as any);
    render(<AuthView />);
    await userEvent.click(screen.getByRole('button', { name: 'Criar Conta' }));
    await userEvent.type(screen.getByLabelText('Nome Completo'), 'Pessoa Teste');
    await userEvent.type(screen.getByLabelText('E-mail'), 'a@example.test');
    await userEvent.type(screen.getByLabelText('Senha'), 'password');
    const submit = screen.getByRole('button', { name: 'Criar Minha Conta' });
    await userEvent.click(submit);
    expect(signUp).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('checkbox', { name: /autorizo/ }));
    await userEvent.click(submit);
    expect(signUp).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('checkbox', { name: /18 anos/ }));
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(new Response(`${LEAKED}:42`));
    await userEvent.click(submit);
    expect((await screen.findByRole('alert')).textContent).toContain('vazamentos');
    expect(signUp).not.toHaveBeenCalled();
    await userEvent.click(submit);
    expect((await screen.findByRole('status')).textContent).toContain('Quase lá');
    expect(signUp.mock.calls[0][0].options!.data).toHaveProperty('privacy_version');
  });
});
