import { readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import index from '../services/bibleIndex.json';
import { adjacentChapter, BIBLE } from '../services/bibleService';

describe('Bible index', () => {
  it('has 66 uniquely identified books, 1,189 chapters and the 31,105 verse numbers of the NVI', () => {
    expect(index).toHaveLength(66);
    expect(new Set(index.map((b) => b.abbrev)).size).toBe(66);
    expect(new Set(index.map((b) => b.usfm)).size).toBe(66);
    expect(index.flatMap((b) => b.verseCounts)).toHaveLength(1189);
    expect(index.flatMap((b) => b.verseCounts).reduce((a, b) => a + b, 0)).toBe(31105);
    expect(index.filter((b) => !/^[A-Z1-3][A-Z]{2}$/.test(b.usfm))).toEqual([]);
    expect(BIBLE.filter((b) => b.name === b.abbrev)).toEqual([]);
  });

  it('keeps no copy of the Bible text in the published files (LDC-009)', () => {
    expect(readdirSync('public', { recursive: true }).filter((f) => String(f).endsWith('.json'))).toEqual([]);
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
});
