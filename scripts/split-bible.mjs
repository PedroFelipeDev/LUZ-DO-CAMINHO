/**
 * Splits a full Bible file ([{ abbrev, chapters: string[][] }]) into one file per book plus the
 * index the app bundles. Usage: node scripts/split-bible.mjs path/to/full-bible.json
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const books = JSON.parse(readFileSync(process.argv[2], 'utf8').replace(/^\uFEFF/, ''));
// Accent-free file names behave the same on every system and server
const fileName = (abbrev) => (abbrev === 'jó' ? 'job' : abbrev);

mkdirSync('public/bible', { recursive: true });
for (const { abbrev, chapters } of books) {
  writeFileSync(`public/bible/${fileName(abbrev)}.json`, JSON.stringify(chapters) + '\n');
}
writeFileSync(
  'services/bibleIndex.json',
  `[\n${books
    .map(({ abbrev, chapters }) =>
      `  ${JSON.stringify({ abbrev, file: fileName(abbrev), verseCounts: chapters.map((c) => c.length) })}`)
    .join(',\n')}\n]\n`,
);
