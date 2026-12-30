import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import index from '../services/bibleIndex.json';
import { adjacentChapter, BIBLE } from '../services/bibleService';

const books = index.map((b) => ({
  ...b,
  chapters: JSON.parse(readFileSync(`public/bible/nbv/${b.file}.json`, 'utf8')) as string[][],
}));

describe('Bible data', () => {
  it('has 66 uniquely identified books and 1,189 chapters', () => {
    expect(books).toHaveLength(66);
    expect(new Set(books.map((b) => b.abbrev)).size).toBe(66);
    expect(new Set(books.map((b) => b.file)).size).toBe(66);
    expect(books.reduce((n, b) => n + b.chapters.length, 0)).toBe(1189);
  });

  it('has no empty chapter or verse', () => {
    const empty = books.flatMap((b) =>
      b.chapters.flatMap((c, i) => (c.length === 0 || c.some((v) => !v.trim()) ? [`${b.abbrev} ${i + 1}`] : [])),
    );
    expect(empty).toEqual([]);
  });

  it('has an index that matches the text', () => {
    expect(books.map((b) => b.chapters.map((c) => c.length))).toEqual(books.map((b) => b.verseCounts));
    expect(BIBLE.filter((b) => b.name === b.abbrev)).toEqual([]);
  });

  it('walks every chapter in both directions (LDC-021)', () => {
    let at = { book: BIBLE[0], chapterIndex: 0 };
    let steps = 1;
    for (let next = adjacentChapter('gn', 0, 1); next; next = adjacentChapter(at.book.abbrev, at.chapterIndex, 1)) {
      const back = adjacentChapter(next.book.abbrev, next.chapterIndex, -1)!;
      expect([back.book.abbrev, back.chapterIndex]).toEqual([at.book.abbrev, at.chapterIndex]);
      at = next;
      steps++;
    }
    expect([steps, at.book.abbrev]).toEqual([1189, 'ap']);
    expect(adjacentChapter('gn', 0, -1)).toBeNull();
  });

  it('is the licensed text, with its credit and no leftovers (LDC-009)', () => {
    const verse = (abbrev: string, c: number, v: number) => books.find((b) => b.abbrev === abbrev)!.chapters[c - 1][v - 1];
    expect(verse('jo', 3, 16)).toBe(
      'Porque Deus amou tanto o mundo que deu o seu Filho único para que todo aquele que crer nele não pereça, mas tenha a vida eterna.',
    );
    const licence = readFileSync('public/bible/nbv/LICENCA.txt', 'utf8');
    expect(licence).toContain('Copyright © 2007, 2010 by Biblica, Inc.');
    expect(licence).toContain('https://creativecommons.org/licenses/by-sa/4.0');
    const odd = books.flatMap((b) => b.chapters.flat().filter((v) => /[`<>\\]|\s\s| [,.;:?!\]]|^—$/.test(v)));
    expect(odd).toEqual([]);
  });
});
