import index from './bibleIndex.json';

export interface BibleBook {
    abbrev: string;
    name: string;
    /** Number of verses in each chapter. */
    verseCounts: number[];
}

export const BOOK_NAMES: { [key: string]: string } = {
    "gn": "Gênesis",
    "ex": "Êxodo",
    "lv": "Levítico",
    "nm": "Números",
    "dt": "Deuteronômio",
    "js": "Josué",
    "jz": "Juízes",
    "rt": "Rute",
    "1sm": "1 Samuel",
    "2sm": "2 Samuel",
    "1rs": "1 Reis",
    "2rs": "2 Reis",
    "1cr": "1 Crônicas",
    "2cr": "2 Crônicas",
    "ed": "Esdras",
    "ne": "Neemias",
    "et": "Ester",
    "jó": "Jó",
    "sl": "Salmos",
    "pv": "Provérbios",
    "ec": "Eclesiastes",
    "ct": "Cânticos",
    "is": "Isaías",
    "jr": "Jeremias",
    "lm": "Lamentações",
    "ez": "Ezequiel",
    "dn": "Daniel",
    "os": "Oséias",
    "jl": "Joel",
    "am": "Amós",
    "ob": "Obadias",
    "jn": "Jonas",
    "mq": "Miquéias",
    "na": "Naum",
    "hc": "Habacuque",
    "sf": "Sofonias",
    "ag": "Ageu",
    "zc": "Zacarias",
    "ml": "Malaquias",
    "mt": "Mateus",
    "mc": "Marcos",
    "lc": "Lucas",
    "jo": "João",
    "atos": "Atos",
    "rm": "Romanos",
    "1co": "1 Coríntios",
    "2co": "2 Coríntios",
    "gl": "Gálatas",
    "ef": "Efésios",
    "fp": "Filipenses",
    "cl": "Colossenses",
    "1ts": "1 Tessalonicenses",
    "2ts": "2 Tessalonicenses",
    "1tm": "1 Timóteo",
    "2tm": "2 Timóteo",
    "tt": "Tito",
    "fm": "Filemom",
    "hb": "Hebreus",
    "tg": "Tiago",
    "1pe": "1 Pedro",
    "2pe": "2 Pedro",
    "1jo": "1 João",
    "2jo": "2 João",
    "3jo": "3 João",
    "jd": "Judas",
    "ap": "Apocalipse"
};

const NEW_TESTAMENT = new Set([
    'mt', 'mc', 'lc', 'jo', 'atos', 'rm', '1co', '2co', 'gl', 'ef', 'fp', 'cl',
    '1ts', '2ts', '1tm', '2tm', 'tt', 'fm', 'hb', 'tg', '1pe', '2pe', '1jo',
    '2jo', '3jo', 'jd', 'ap',
]);

export const isNewTestament = (abbrev: string): boolean => NEW_TESTAMENT.has(abbrev.toLowerCase());

/** Every book in canonical order. Bundled with the app, so lists and links need no download. */
export const BIBLE: BibleBook[] = index.map(({ abbrev, verseCounts }) => ({
    abbrev,
    name: BOOK_NAMES[abbrev] ?? abbrev,
    verseCounts,
}));

export interface ChapterPosition {
    book: BibleBook;
    chapterIndex: number;
}

/** The chapter before or after another one, crossing books; null at either end of the Bible. */
export const adjacentChapter = (abbrev: string, chapterIndex: number, step: 1 | -1): ChapterPosition | null => {
    const bookIndex = BIBLE.findIndex(b => b.abbrev === abbrev);
    const book = BIBLE[bookIndex];
    if (!book) return null;
    const next = chapterIndex + step;
    if (next >= 0 && next < book.verseCounts.length) return { book, chapterIndex: next };
    const neighbour = BIBLE[bookIndex + step];
    return neighbour ? { book: neighbour, chapterIndex: step > 0 ? 0 : neighbour.verseCounts.length - 1 } : null;
};

const texts = new Map<string, Promise<string[][]>>();

const loadBook = (abbrev: string): Promise<string[][]> => {
    let text = texts.get(abbrev);
    if (!text) {
        const file = index.find(b => b.abbrev === abbrev)?.file;
        text = fetch(`/bible/blivre/${file}.json`).then(response => {
            if (!response.ok) throw new Error(`Bible text unavailable (${response.status})`);
            return response.json();
        });
        // A failed download must not be remembered, or retrying could never work
        text.catch(() => texts.delete(abbrev));
        texts.set(abbrev, text);
    }
    return text;
};

/** The verses of one chapter. The text of its book is downloaded once per visit. */
export const loadChapter = async (abbrev: string, chapterIndex: number): Promise<string[]> =>
    (await loadBook(abbrev))[chapterIndex];
