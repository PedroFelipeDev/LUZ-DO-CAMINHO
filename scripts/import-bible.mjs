/**
 * Writes the Bible text used by the app: one file per book plus the index the app bundles.
 * Source: the "verse per line" file of the Bíblia Livre, bliv-tr_vpl.zip in
 * https://github.com/blivre/BibliaLivre/releases/tag/2018.2.0 (other translations in that format also work)
 * Usage: node scripts/import-bible.mjs path/to/bliv-tr_vpl.txt
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

// Our abbreviations in canonical order, with the codes of the source file
const BOOKS = {
  gn: 'GEN', ex: 'EXO', lv: 'LEV', nm: 'NUM', dt: 'DEU', js: 'JOS', jz: 'JDG', rt: 'RUT', '1sm': '1SA', '2sm': '2SA',
  '1rs': '1KI', '2rs': '2KI', '1cr': '1CH', '2cr': '2CH', ed: 'EZR', ne: 'NEH', et: 'EST', jó: 'JOB', sl: 'PSA', pv: 'PRO',
  ec: 'ECC', ct: 'SOL', is: 'ISA', jr: 'JER', lm: 'LAM', ez: 'EZE', dn: 'DAN', os: 'HOS', jl: 'JOE', am: 'AMO', ob: 'OBA',
  jn: 'JON', mq: 'MIC', na: 'NAH', hc: 'HAB', sf: 'ZEP', ag: 'HAG', zc: 'ZEC', ml: 'MAL', mt: 'MAT', mc: 'MAR', lc: 'LUK',
  jo: 'JOH', atos: 'ACT', rm: 'ROM', '1co': '1CO', '2co': '2CO', gl: 'GAL', ef: 'EPH', fp: 'PHI', cl: 'COL', '1ts': '1TH',
  '2ts': '2TH', '1tm': '1TI', '2tm': '2TI', tt: 'TIT', fm: 'PHM', hb: 'HEB', tg: 'JAM', '1pe': '1PE', '2pe': '2PE',
  '1jo': '1JO', '2jo': '2JO', '3jo': '3JO', jd: 'JUD', ap: 'REV',
};
// Accent-free file names behave the same on every system and server
const fileName = (abbrev) => (abbrev === 'jó' ? 'job' : abbrev);

/** Spacing only; the words are never changed. */
const tidy = (text) => text
  .replace(/\s+/g, ' ')
  .replace(/ (?=[\],.;:?!])/g, '')
  .replace(/(?<=\p{Ll}[.;:?!])(?=\p{Lu})/gu, ' ')
  .trim();

const wanted = new Set(Object.values(BOOKS));
const source = {};
for (const line of readFileSync(process.argv[2], 'utf8').replace(/^\uFEFF/, '').split(/\r?\n/)) {
  if (!line) continue;
  const match = line.match(/^(\S+) (\d+):(\d+) (.*)$/);
  if (!match) throw new Error(`Unexpected line: ${line.slice(0, 80)}`);
  const [, book, chapter, verse, text] = match;
  if (!wanted.has(book)) continue; // Books outside the 66 the app shows
  const verses = ((source[book] ??= [])[chapter - 1] ??= []);
  if (Number(verse) !== verses.length + 1) throw new Error(`Verse out of order: ${book} ${chapter}:${verse}`);
  verses.push(tidy(text));
}

mkdirSync('public/bible/blivre', { recursive: true });
const index = Object.entries(BOOKS).map(([abbrev, code]) => {
  const chapters = source[code];
  if (!chapters || Array.from(chapters).some((c) => !c)) throw new Error(`Incomplete book: ${code}`);
  writeFileSync(`public/bible/blivre/${fileName(abbrev)}.json`, JSON.stringify(chapters) + '\n');
  return JSON.stringify({ abbrev, file: fileName(abbrev), verseCounts: chapters.map((c) => c.length) });
});
writeFileSync('services/bibleIndex.json', `[\n  ${index.join(',\n  ')}\n]\n`);
