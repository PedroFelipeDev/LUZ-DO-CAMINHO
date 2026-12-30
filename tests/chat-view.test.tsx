import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeSupabase, signInAs, USER_A } from './support/fakeSupabase';

const event = (text: string, finishReason?: string) =>
  `data: ${JSON.stringify({ candidates: [{ content: { parts: [{ text }] }, finishReason }] })}\n\n`;

let db: FakeSupabase;
let chatReplies: Response[];
let sent: { role: string; text: string }[][];

const openChat = async () => {
  vi.resetModules();
  const { default: ChatView } = await import('../components/ChatView');
  const onNavigate = vi.fn();
  render(<ChatView onNavigate={onNavigate} />);
  return onNavigate;
};
const type = async (text: string) => {
  const input = screen.getByRole('textbox');
  await waitFor(() => expect(screen.getByText('Explique João 3:16').closest('button')!.disabled).toBe(false));
  await userEvent.type(input, `${text}{Enter}`);
};

beforeEach(() => {
  db = new FakeSupabase();
  chatReplies = [];
  sent = [];
  vi.stubGlobal('fetch', async (url: RequestInfo | URL, init: RequestInit = {}) => {
    if (String(url) !== '/api/chat') return db.fetch(url, init);
    sent.push(JSON.parse(String(init.body)).messages);
    return chatReplies.shift()!;
  });
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe('ChatView', () => {
  it('shows and stores a complete exchange', async () => {
    signInAs(USER_A);
    chatReplies = [new Response(event('Graça é ') + event('favor.', 'STOP'))];
    await openChat();
    await type('O que é?');
    expect(await screen.findByText('Graça é favor.')).toBeTruthy();
    await waitFor(() => expect(db.rows('chat_messages').map((m) => m.text)).toEqual(['O que é?', 'Graça é favor.']));
  });

  it('marks a cut reply, stores nothing and recovers on retry (LDC-015)', async () => {
    signInAs(USER_A);
    chatReplies = [new Response(event('Graça é ')), new Response(event('Resposta inteira.', 'STOP'))];
    await openChat();
    await type('O que é?');
    expect((await screen.findByRole('alert')).textContent).toContain('interrompida');
    expect(document.querySelector('.animate-pulse')).toBeNull();
    expect(db.rows('chat_messages')).toEqual([]);

    await userEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }));
    expect(await screen.findByText('Resposta inteira.')).toBeTruthy();
    expect(sent[1]).toEqual([{ role: 'user', text: 'O que é?' }]);
    await waitFor(() => expect(db.rows('chat_messages')).toHaveLength(2));
  });

  it.each([
    ['the daily limit', () => Response.json({ error: 'daily_limit' }, { status: 429 }), 'limite de perguntas de hoje'],
    ['the limit per minute', () => Response.json({ error: 'slow_down' }, { status: 429 }), 'Aguarde um minuto'],
    ['the limit of the app', () => Response.json({ error: 'app_limit' }, { status: 503 }), 'limite de uso de hoje'],
    ['a blocked question', () => new Response('data: {"promptFeedback":{"blockReason":"SAFETY"}}\n\n'), '188'],
    ['a blocked reply', () => new Response(event('começo', 'SAFETY')), '188'],
  ])('explains %s', async (_, reply, message) => {
    signInAs(USER_A);
    chatReplies = [reply()];
    await openChat();
    await type('oi');
    expect((await screen.findByRole('alert')).textContent).toContain(message);
    expect(db.rows('chat_messages')).toEqual([]);
  });

  it('asks signed-out visitors to sign in (LDC-001)', async () => {
    const onNavigate = await openChat();
    await userEvent.click(await screen.findByRole('button', { name: 'Entrar' }));
    expect(onNavigate).toHaveBeenCalledWith('profile');
    expect(sent).toEqual([]);
  });
});
