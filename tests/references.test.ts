import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BOOK_NAMES, isNewTestament } from '../services/bibleService';
import { formatReference, parseNavKey, parseReference, referenceToNavKey } from '../services/references';

const books = (JSON.parse(readFileSync('public/bible.json', 'utf8').replace(/^\uFEFF/, '')) as { abbrev: string }[]).map(
  ({ abbrev }) => ({ abbrev, name: BOOK_NAMES[abbrev] }),
);

describe('book metadata (LDC-011)', () => {
  it('names every book in the data', () => {
    expect(books.filter((b) => !b.name)).toEqual([]);
    expect(BOOK_NAMES['atos']).toBe('Atos');
    expect(BOOK_NAMES['jó']).toBe('Jó');
  });

  it('splits the canon 39/27 with Acts in the New Testament', () => {
    expect(books.filter((b) => isNewTestament(b.abbrev))).toHaveLength(27);
    expect(isNewTestament('atos')).toBe(true);
  });
});

describe('references (LDC-012)', () => {
  it.each([
    ['João 3', 'jo-2'],
    ['João 3:16', 'jo-2-16'],
    ['João 3:2-4, 10', 'jo-2-2'],
    ['1 João 4:8', '1jo-3-8'],
    ['Jó 1:1', 'jó-0-1'],
    ['jó 1', 'jó-0'],
    ['atos 2', 'atos-1'],
    ['Genesis 1:3', 'gn-0-3'],
  ])('resolves %s', (ref, key) => {
    expect(referenceToNavKey(ref, books)).toBe(key);
  });

  it('rejects text that is not a passage', () => {
    expect(referenceToNavKey('Chat AI', books)).toBeNull();
    expect(referenceToNavKey('Livro 3', books)).toBeNull();
    expect(parseReference('')).toBeNull();
    expect(parseNavKey('Chat')).toBeNull();
  });

  it('formats verse ranges numerically and reads them back', () => {
    expect(formatReference('João', 3, [10, 2, 3, 4])).toBe('João 3:2-4, 10');
    expect(referenceToNavKey(formatReference('João', 3, [10, 2]), books)).toBe('jo-2-2');
  });
});
