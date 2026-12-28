import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const books: { abbrev: string; chapters: string[][] }[] = JSON.parse(
  readFileSync('public/bible.json', 'utf8').replace(/^\uFEFF/, ''),
);

describe('Bible data', () => {
  it('has 66 uniquely identified books and 1,189 chapters', () => {
    expect(books).toHaveLength(66);
    expect(new Set(books.map((b) => b.abbrev)).size).toBe(66);
    expect(books.reduce((n, b) => n + b.chapters.length, 0)).toBe(1189);
  });

  it('has no empty chapter or verse', () => {
    const empty = books.flatMap((b) =>
      b.chapters.flatMap((c, i) => (c.length === 0 || c.some((v) => !v.trim()) ? [`${b.abbrev} ${i + 1}`] : [])),
    );
    expect(empty).toEqual([]);
  });
});
