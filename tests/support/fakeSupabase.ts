/** In-memory Supabase double (auth plus the PostgREST subset the app uses). Synthetic data only. */
type Row = Record<string, any>;

const UNIQUE: Record<string, string[]> = {
  favorites: ['user_id', 'verse_ref'],
  notes: ['user_id', 'book_abbrev', 'chapter_index'],
  reading_logs: ['user_id', 'read_date'],
  verse_notes: ['user_id', 'verse_key'],
  highlights: ['user_id', 'verse_key'],
};

export const USER_A = '00000000-0000-4000-8000-00000000000a';
export const USER_B = '00000000-0000-4000-8000-00000000000b';

export interface Fault {
  path: string;
  method?: string;
  status: number;
}

export class FakeSupabase {
  tables: Record<string, Row[]> = {};
  faults: Fault[] = [];
  /** Other GET responses, by path and query, such as /api/bible?passage=GEN.1. */
  files: Record<string, unknown> = {};
  requests: { method: string; path: string }[] = [];
  private nextId = 1;

  seed(table: string, rows: Row[]) {
    (this.tables[table] ??= []).push(...rows.map((r) => ({ id: this.nextId++, ...r })));
  }

  rows(table: string): Row[] {
    return this.tables[table] ?? [];
  }

  fetch = async (input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> => {
    const url = new URL(input instanceof Request ? input.url : String(input), 'http://localhost');
    const method = (init.method ?? 'GET').toUpperCase();
    const headers = new Headers(init.headers);
    const json = (status: number, body?: unknown, extra: Record<string, string> = {}) =>
      new Response(body === undefined || method === 'HEAD' ? null : JSON.stringify(body), {
        status,
        headers: { 'content-type': 'application/json', ...extra },
      });
    this.requests.push({ method, path: url.pathname + url.search });

    const fault = this.faults.find((f) => url.pathname.includes(f.path) && (!f.method || f.method === method));
    if (fault) return json(fault.status, { message: 'injected failure', code: 'XX000' });
    if (url.pathname + url.search in this.files) return json(200, this.files[url.pathname + url.search]);
    if (!url.pathname.startsWith('/rest/v1/')) return json(404, { message: 'not found' });

    const table = url.pathname.split('/').pop()!;
    const all = (this.tables[table] ??= []);
    const filters = [...url.searchParams].filter(([, v]) => /^(eq|in)\./.test(v));
    const matches = (value: unknown, filter: string) =>
      filter.startsWith('eq.')
        ? String(value) === filter.slice(3)
        : (filter.slice(4, -1).match(/"[^"]*"|[^,]+/g) ?? []).map((v) => v.replace(/"/g, '')).includes(String(value));
    const hits = all.filter((row) => filters.every(([k, v]) => matches(row[k], v)));

    if (method === 'GET' || method === 'HEAD') {
      const order = (url.searchParams.get('order') ?? '').split(',').filter(Boolean).map((o) => o.split('.'));
      const sorted = [...hits].sort((a, b) => {
        for (const [k, dir] of order) {
          if (a[k] !== b[k]) return (a[k] > b[k] ? 1 : -1) * (dir === 'desc' ? -1 : 1);
        }
        return 0;
      });
      // Supabase never returns more than 1,000 rows at once
      const limit = Math.min(1000, Number(url.searchParams.get('limit') ?? Infinity));
      const offset = Number(url.searchParams.get('offset') ?? 0);
      const page = sorted.slice(offset, offset + limit);
      return json(200, page, { 'content-range': `0-${page.length}/${hits.length}` });
    }
    if (method === 'DELETE') {
      this.tables[table] = all.filter((row) => !hits.includes(row));
      return json(204);
    }
    if (method === 'POST') {
      const prefer = headers.get('prefer') ?? '';
      for (const row of [JSON.parse(String(init.body))].flat()) {
        const existing = UNIQUE[table] && all.find((x) => UNIQUE[table].every((k) => x[k] === row[k]));
        if (!existing) all.push({ id: this.nextId++, created_at: new Date().toISOString(), ...row });
        else if (prefer.includes('merge-duplicates')) Object.assign(existing, row);
        else if (!prefer.includes('ignore-duplicates')) return json(409, { code: '23505', message: 'duplicate key' });
      }
      return json(201);
    }
    return json(405, {});
  };
}

const base64Url = (value: unknown) => btoa(JSON.stringify(value)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

/** Stores a synthetic session the way supabase-js does. */
export const signInAs = (userId: string) => {
  const exp = Math.floor(Date.now() / 1000) + 3600;
  const user = { id: userId, aud: 'authenticated', email: 'teste@example.test', user_metadata: {}, app_metadata: {}, created_at: '' };
  localStorage.setItem(
    'sb-fake-auth-token',
    JSON.stringify({
      access_token: `${base64Url({ alg: 'HS256', typ: 'JWT' })}.${base64Url({ sub: userId, exp })}.c2ln`,
      refresh_token: 'synthetic',
      token_type: 'bearer',
      expires_in: 3600,
      expires_at: exp,
      user,
    }),
  );
};
