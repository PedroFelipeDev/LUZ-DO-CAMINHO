import { BibleBook } from './bibleService';

/** Lower-cases and strips accents so "genesis" matches "Gênesis". */
export const normalizeText = (value: string): string =>
  value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

export interface ParsedReference {
  bookName: string;
  chapter: number;
  /** First verse of the reference, when it names one. */
  verse?: number;
}

/** Parses "João 3", "João 3:16", "João 3:2-4, 10". */
export const parseReference = (ref: string): ParsedReference | null => {
  const match = ref.trim().match(/^(.+?)\s+(\d+)(?::(\d+)(?:\s*[-,]\s*\d+)*)?$/);
  if (!match) return null;
  return {
    bookName: match[1],
    chapter: Number(match[2]),
    ...(match[3] ? { verse: Number(match[3]) } : {}),
  };
};

/** "João 3:2-4, 10" from the book, chapter and any order of verse numbers. */
export const formatReference = (bookName: string, chapter: number, verses: number[]): string => {
  const nums = [...verses].sort((a, b) => a - b);
  if (nums.length === 0) return `${bookName} ${chapter}`;
  const ranges: string[] = [];
  let start = nums[0];
  let prev = nums[0];
  for (const n of [...nums.slice(1), NaN]) {
    if (n === prev + 1) {
      prev = n;
      continue;
    }
    ranges.push(start === prev ? `${start}` : `${start}-${prev}`);
    start = prev = n;
  }
  return `${bookName} ${chapter}:${ranges.join(', ')}`;
};

/** Navigation keys: "jo-2" (chapter index 2) or "jo-2-16" (plus verse number). */
export interface NavTarget {
  bookAbbrev: string;
  chapterIndex: number;
  verse?: number;
}

export const toNavKey = ({ bookAbbrev, chapterIndex, verse }: NavTarget): string =>
  verse ? `${bookAbbrev}-${chapterIndex}-${verse}` : `${bookAbbrev}-${chapterIndex}`;

export const parseNavKey = (key: string | null): NavTarget | null => {
  const match = key?.match(/^([^-]+)-(\d+)(?:-(\d+))?$/);
  if (!match) return null;
  return {
    bookAbbrev: match[1],
    chapterIndex: Number(match[2]),
    ...(match[3] ? { verse: Number(match[3]) } : {}),
  };
};

/** Resolves a saved reference against the loaded books. */
export const referenceToNavKey = (ref: string, bible: Pick<BibleBook, 'abbrev' | 'name'>[]): string | null => {
  const parsed = parseReference(ref);
  if (!parsed) return null;
  const wanted = normalizeText(parsed.bookName);
  // Accent-sensitive match first: "Jó" and "Jo" (João) differ only by the accent.
  const exact = parsed.bookName.toLowerCase();
  const book =
    bible.find((b) => b.name?.toLowerCase() === exact) ??
    bible.find((b) => b.abbrev.toLowerCase() === exact) ??
    bible.find((b) => normalizeText(b.name ?? '') === wanted);
  if (!book) return null;
  return toNavKey({ bookAbbrev: book.abbrev, chapterIndex: parsed.chapter - 1, verse: parsed.verse });
};
