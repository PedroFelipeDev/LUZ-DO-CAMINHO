import { readFileSync } from 'node:fs';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeSupabase, signInAs, USER_A } from './support/fakeSupabase';

let db: FakeSupabase;

const openGate = async (acceptedAtSignUp?: string) => {
  signInAs(USER_A);
  if (acceptedAtSignUp) {
    const session = JSON.parse(localStorage.getItem('sb-fake-auth-token')!);
    session.user.user_metadata.privacy_version = acceptedAtSignUp;
    localStorage.setItem('sb-fake-auth-token', JSON.stringify(session));
  }
  vi.resetModules();
  const { default: ConsentGate } = await import('../components/ConsentGate');
  render(<ConsentGate />);
  return (await import('../services/consent')).PRIVACY_VERSION;
};
const checked = () => waitFor(() => expect(db.requests.some((r) => r.path.includes('privacy_consents'))).toBe(true));

beforeEach(() => {
  db = new FakeSupabase();
  vi.stubGlobal('fetch', db.fetch);
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe('consent (LDC-049)', () => {
  it('asks once, and needs both statements', async () => {
    const version = await openGate();
    const accept = await screen.findByRole('button', { name: 'Aceitar e continuar' });
    await userEvent.click(screen.getByRole('checkbox', { name: /18 anos/ }));
    await userEvent.click(accept);
    expect(db.rows('privacy_consents')).toEqual([]);
    await userEvent.click(screen.getByRole('checkbox', { name: /autorizo/ }));
    await userEvent.click(accept);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(db.rows('privacy_consents')).toMatchObject([{ version }]);
  });

  it('turns the acceptance given at sign-up into a record, without asking again', async () => {
    const { PRIVACY_VERSION } = await import('../services/consent');
    await openGate(PRIVACY_VERSION);
    await waitFor(() => expect(db.rows('privacy_consents')).toMatchObject([{ version: PRIVACY_VERSION }]));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('does not ask when the current version was accepted, but does for an older one', async () => {
    const { PRIVACY_VERSION } = await import('../services/consent');
    db.seed('privacy_consents', [{ user_id: USER_A, version: PRIVACY_VERSION }]);
    await openGate();
    await checked();
    expect(screen.queryByRole('dialog')).toBeNull();
    db.tables.privacy_consents = [{ user_id: USER_A, version: '2020-01-01' }];
    await openGate();
    expect(await screen.findByRole('dialog')).toBeTruthy();
  });

  it('does not stop the reader when the check fails, and signs out on refusal', async () => {
    db.faults = [{ path: 'privacy_consents', status: 400 }];
    await openGate();
    await checked();
    expect(screen.queryByRole('dialog')).toBeNull();
    db.faults = [];
    await openGate();
    await userEvent.click(await screen.findByRole('button', { name: /Agora não/ }));
    await waitFor(() => expect(localStorage.getItem('sb-fake-auth-token')).toBeNull());
    expect(db.rows('privacy_consents')).toEqual([]);
  });
});

it('keeps the browser policy limited to this project and the function short (LDC-047)', () => {
  const config = readFileSync('vercel.json', 'utf8');
  expect(config).not.toContain('*.supabase.co');
  expect(JSON.parse(config).functions['api/chat.ts'].maxDuration).toBeLessThanOrEqual(120);
});
