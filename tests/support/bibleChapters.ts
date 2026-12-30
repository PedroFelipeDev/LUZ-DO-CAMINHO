import index from '../../services/bibleIndex.json';

/** Invented chapters in the format of the YouVersion Platform. The real text may not be kept in this repository. */
export const COPYRIGHT = 'Aviso sintético ® Biblica';

export const syntheticChapters = (...abbrevs: string[]): Record<string, unknown> =>
  Object.fromEntries(
    index.filter((b) => abbrevs.includes(b.abbrev)).flatMap((b) =>
      b.verseCounts.map((count, c) => {
        const verses = Array.from({ length: count }, (_, v) =>
          `<div class="p"><span class="yv-v" v="${v + 1}"></span><span class="yv-vlbl">${v + 1}</span>Frase ${v + 1} de teste.</div>`);
        return [`/api/bible?passage=${b.usfm}.${c + 1}`, { html: `<div>${verses.join('')}</div>`, copyright: COPYRIGHT }];
      }),
    ),
  );
