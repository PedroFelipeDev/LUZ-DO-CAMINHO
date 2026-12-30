// @vitest-environment node
import { readdirSync, readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { beforeAll, describe, expect, it } from 'vitest';

const A = '00000000-0000-4000-8000-00000000000a';
const B = '00000000-0000-4000-8000-00000000000b';
const DIR = 'supabase/migrations';
const migrations = readdirSync(DIR).sort().map((f) => readFileSync(`${DIR}/${f}`, 'utf8'));

/** The parts of a Supabase project the migrations rely on. */
const PLATFORM = `
  create role anon; create role authenticated;
  create schema auth; create schema storage;
  create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
  create table storage.objects (id serial primary key, bucket_id text, name text);
  alter table storage.objects enable row level security;
  create function storage.foldername(name text) returns text[] language sql immutable as
    $$ select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
  grant usage on schema public, auth, storage to anon, authenticated;
  grant all on storage.objects to authenticated;
  grant usage on all sequences in schema storage to authenticated;
  alter default privileges in schema public grant all on tables to anon, authenticated;
  alter default privileges in schema public grant all on sequences to anon, authenticated;
  insert into auth.users values ('${A}'), ('${B}');
`;

let db: PGlite;

const as = async <T>(user: string | null, sql: string): Promise<T[]> => {
  await db.exec(`set role ${user ? 'authenticated' : 'anon'}; set request.jwt.claim.sub = '${user ?? ''}';`);
  try {
    return (await db.query<T>(sql)).rows;
  } finally {
    await db.exec('reset role; reset request.jwt.claim.sub;');
  }
};

beforeAll(async () => {
  db = new PGlite();
  await db.exec(PLATFORM);
  for (const sql of migrations) await db.exec(sql);
}, 60_000);

describe('migrations (LDC-018)', () => {
  it('can run again without errors or data loss', async () => {
    await as(A, `insert into notes (user_id, book_abbrev, chapter_index, text) values ('${A}', 'gn', 0, 'fica')`);
    for (const sql of migrations) await db.exec(sql);
    expect(await as(A, 'select text from notes')).toEqual([{ text: 'fica' }]);
  });

  it('protects every table with row level security', async () => {
    const { rows } = await db.query(
      `select relname from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and not relrowsecurity`,
    );
    expect(rows).toEqual([]);
  });

  it.each([
    ['favorites', `(user_id, verse_ref, text) values ('${A}', 'João 3', 'x')`],
    ['notes', `(user_id, book_abbrev, chapter_index, text) values ('${A}', 'jo', 2, 'x')`],
    ['chat_messages', `(user_id, role, text) values ('${A}', 'user', 'x')`],
    ['reading_logs', `(user_id) values ('${A}')`],
    ['verse_notes', `(user_id, verse_key, verse_ref, text) values ('${A}', 'jo-2-1', 'João 3:1', 'x')`],
    ['highlights', `(user_id, verse_key) values ('${A}', 'jo-2-1')`],
    ['saved_replies', `(user_id, kind, text) values ('${A}', 'note', 'x')`],
  ])('isolates %s between users', async (table, insert) => {
    await as(A, `insert into ${table} ${insert}`);
    expect((await as(A, `select 1 from ${table}`)).length).toBeGreaterThan(0);
    expect(await as(B, `select 1 from ${table}`)).toEqual([]);
    await expect(as(null, `select 1 from ${table}`)).rejects.toThrow(/permission denied/);
    expect(await as(B, `delete from ${table} returning 1`)).toEqual([]);
    await expect(as(B, `insert into ${table} ${insert}`)).rejects.toThrow(/row-level security/);
    await expect(as(A, `truncate ${table}`)).rejects.toThrow(/permission denied/);
  });

  it('evaluates the user once per query in every policy (LDC-042)', async () => {
    const { rows } = await db.query<{ qual: string }>(
      `select tablename, qual from pg_policies where schemaname = 'public' and qual like '%auth.uid()%' and qual not ilike '%select auth.uid()%'`,
    );
    expect(rows).toEqual([]);
  });

  it('restricts photo files to their owner folder', async () => {
    await as(A, `insert into storage.objects (bucket_id, name) values ('avatars', '${A}/f.jpg')`);
    expect(await as(B, 'select 1 from storage.objects')).toEqual([]);
    await expect(
      as(B, `insert into storage.objects (bucket_id, name) values ('avatars', '${A}/g.jpg')`),
    ).rejects.toThrow(/row-level security/);
  });

  it('shows only published devotionals', async () => {
    await db.exec(`insert into devotionals (date_day, date_month, title, preview, is_published)
                   values ('1', 'JAN', 'publicado', 'x', true), ('2', 'JAN', 'rascunho', 'x', false)`);
    expect(await as(null, 'select title from devotionals')).toEqual([{ title: 'publicado' }]);
    await expect(as(A, 'delete from devotionals')).rejects.toThrow(/permission denied/);
  });
});

describe('AI allowance (LDC-001)', () => {
  const consume = (user: string | null) => as<{ ok: boolean }>(user, 'select consume_ai_quota() as ok');

  it('allows 50 requests a day per user, then refuses', async () => {
    const results: boolean[] = [];
    for (let i = 0; i < 52; i++) results.push((await consume(A))[0].ok);
    expect(results.filter(Boolean)).toHaveLength(50);
    expect(results.slice(50)).toEqual([false, false]);
    expect((await consume(B))[0].ok).toBe(true);
  });

  it('is closed to visitors, and the counter to everyone', async () => {
    await expect(consume(null)).rejects.toThrow(/permission denied/);
    await expect(as(A, 'update ai_usage set request_count = 0')).rejects.toThrow(/permission denied/);
    await expect(as(A, 'select * from ai_usage')).rejects.toThrow(/permission denied/);
  });
});

describe('account deletion (LDC-025)', () => {
  it('removes the caller and all of their rows, and nobody else', async () => {
    await as(B, `insert into notes (user_id, book_abbrev, chapter_index, text) values ('${B}', 'ex', 0, 'de B')`);
    await expect(as(null, 'select delete_own_account()')).rejects.toThrow(/permission denied/);
    await as(A, 'select delete_own_account()');
    expect((await db.query(`select id from auth.users`)).rows).toEqual([{ id: B }]);
    const { rows: tables } = await db.query<{ t: string }>(
      `select table_name as t from information_schema.columns where table_schema = 'public' and column_name = 'user_id'`,
    );
    expect(tables.length).toBeGreaterThanOrEqual(8);
    for (const { t } of tables) {
      expect((await db.query(`select 1 from ${t} where user_id = '${A}'`)).rows, t).toEqual([]);
    }
    expect(await as(B, 'select text from notes')).toEqual([{ text: 'de B' }]);
  });
});
