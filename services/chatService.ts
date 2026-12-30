import { supabase } from './supabase';

export interface ChatTurn {
  role: 'user' | 'model';
  text: string;
}

export type ChatErrorCode = 'sign_in_required' | 'daily_limit' | 'slow_down' | 'app_limit' | 'blocked' | 'unavailable' | 'interrupted';

export class ChatError extends Error {
  constructor(readonly code: ChatErrorCode) {
    super(code);
    this.name = 'ChatError';
  }
}

/** Context limits, kept within what api/chat.ts accepts. */
const MAX_TURNS = 51;
const MAX_CONTEXT_CHARS = 90_000;
export const MAX_QUESTION_CHARS = 4_000;

/** Reasons the model gives for withholding a reply. */
const BLOCK_REASONS = ['SAFETY', 'PROHIBITED_CONTENT', 'BLOCKLIST', 'SPII', 'RECITATION'];

/** The model expects a conversation that starts with the user. */
const toContext = (turns: ChatTurn[]): ChatTurn[] => {
  const recent: ChatTurn[] = [];
  let size = 0;
  for (const turn of turns.filter((t) => t.text.trim()).slice(-MAX_TURNS).reverse()) {
    const text = turn.role === 'user' ? turn.text.slice(0, MAX_QUESTION_CHARS) : turn.text;
    size += text.length;
    if (size > MAX_CONTEXT_CHARS) break;
    recent.unshift({ role: turn.role, text });
  }
  return recent.slice(recent.findIndex((t) => t.role === 'user'));
};

/** Streams the reply, calling onText with the full text so far. Rejects unless the reply is complete. */
export const streamReply = async (turns: ChatTurn[], onText: (text: string) => void): Promise<string> => {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) throw new ChatError('sign_in_required');

  let response: Response;
  try {
    response = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${session.access_token}` },
      body: JSON.stringify({ messages: toContext(turns) }),
    });
  } catch {
    throw new ChatError('unavailable');
  }
  if (response.status === 401) throw new ChatError('sign_in_required');
  if (!response.ok) {
    const { error } = await response.json().catch(() => ({}));
    throw new ChatError((['daily_limit', 'slow_down', 'app_limit'] as const).find((c) => c === error) ?? 'unavailable');
  }
  if (!response.body) throw new ChatError('unavailable');

  let text = '';
  let finished = false;
  let blocked = false;
  let buffer = '';
  const readEvent = (line: string) => {
    if (!line.startsWith('data:')) return;
    const event = JSON.parse(line.slice(5));
    const candidate = event?.candidates?.[0];
    if (event?.promptFeedback?.blockReason || BLOCK_REASONS.includes(candidate?.finishReason)) blocked = true;
    for (const part of candidate?.content?.parts ?? []) {
      if (part.text && !part.thought) text += part.text;
    }
    if (candidate?.finishReason) finished = true;
    onText(text);
  };

  try {
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    for (;;) {
      const { done, value } = await reader.read();
      buffer += done ? decoder.decode() : decoder.decode(value, { stream: true });
      const lines = buffer.split(/\r?\n/);
      buffer = done ? '' : lines.pop()!;
      lines.forEach(readEvent);
      if (done) break;
    }
  } catch {
    throw new ChatError('interrupted');
  }
  if (blocked) throw new ChatError('blocked');
  if (!finished || !text) throw new ChatError('interrupted');
  return text;
};
