/** Reads the chapter HTML of the YouVersion Platform. Everything is kept as text, never inserted as HTML. */

export type Piece =
  | { text: string; style?: 'name' | 'italic' }
  | { note: string }
  | { lineBreak: true }
  | { heading: Piece[] };

export interface Verse {
  /** Titles printed before the verse. */
  headings: Piece[][];
  pieces: Piece[];
  /** Plain words, without titles or notes, for copying and sharing. */
  text: string;
}

const STYLES: Record<string, 'name' | 'italic'> = { nd: 'name', it: 'italic', tl: 'italic', qs: 'italic' };

const readInline = (node: Node, style?: 'name' | 'italic'): Piece[] => {
  if (node.nodeType === Node.TEXT_NODE) {
    const text = node.textContent!.replace(/\s+/g, ' ');
    return text ? [{ text, ...(style ? { style } : {}) }] : [];
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return [];
  const el = node as Element;
  if (el.classList.contains('yv-vlbl')) return [];
  if (el.classList.contains('yv-n')) {
    // Each note starts with its own chapter and verse number, already shown by the app
    const words = [...el.children].filter((c) => !c.classList.contains('fr')).map((c) => c.textContent).join('');
    return [{ note: (words || el.textContent!).replace(/\s+/g, ' ').trim() }];
  }
  const own = STYLES[[...el.classList].find((c) => c in STYLES) ?? ''] ?? style;
  const pieces = [...el.childNodes].flatMap((child) => readInline(child, own));
  // Totals at the end of a list line come without a separating space
  return el.classList.contains('litl') ? [{ text: ' ' }, ...pieces] : pieces;
};

const isBlank = (piece: Piece) => 'text' in piece && !piece.text.trim();

const plainText = (pieces: Piece[]): string =>
  pieces.map((p) => ('text' in p ? p.text : 'note' in p ? '' : ' ')).join('').replace(/\s+/g, ' ').trim();

/** The verses of a chapter in order; position 0 is verse 1. */
export const parseChapter = (html: string): Verse[] => {
  const verses: Verse[] = [];
  let titles: Piece[][] = [];
  let newLine = false;

  const add = (piece: Piece) => {
    const verse = verses[verses.length - 1];
    if (isBlank(piece) && (newLine || verse.pieces.length === 0)) return;
    if (titles.length > 0) {
      verse.pieces.push(...titles.map((heading) => ({ heading })));
      titles = [];
    } else if (newLine && verse.pieces.length > 0) {
      verse.pieces.push({ lineBreak: true });
    }
    newLine = false;
    verse.pieces.push(piece);
  };

  const walk = (node: Node) => {
    const el = node.nodeType === Node.ELEMENT_NODE ? (node as Element) : null;
    if (el?.classList.contains('yv-v')) {
      const number = Number.parseInt(el.getAttribute('v') ?? '', 10);
      // Numbers join notes and highlights to verses, so a skipped one must keep its place
      while (verses.length < number) verses.push({ headings: [], pieces: [], text: '' });
      const verse = verses[verses.length - 1];
      verse.headings = titles;
      titles = [];
      newLine = false;
    } else if (el?.querySelector('.yv-v')) {
      el.childNodes.forEach(walk);
    } else {
      readInline(node).forEach(add);
    }
  };

  const root = new DOMParser().parseFromString(html, 'text/html').body;
  const blocks = root.children.length === 1 ? [...root.children[0].children] : [...root.children];
  for (const block of blocks) {
    const startsVerse = block.querySelector('.yv-v') !== null;
    const isTitle = block.classList.contains('yv-h') || block.classList.contains('d') || verses.length === 0;
    if (isTitle && !startsVerse) {
      const pieces = [...block.childNodes].flatMap((child) => readInline(child));
      // A label such as "Salmo 3" repeats the title of the screen, unless it carries a note
      if (block.classList.contains('cl') && !pieces.some((p) => 'note' in p)) continue;
      if (pieces.some((p) => !isBlank(p))) titles.push(pieces);
      continue;
    }
    newLine = true;
    block.childNodes.forEach(walk);
  }
  if (titles.length > 0 && verses.length > 0) verses[verses.length - 1].pieces.push(...titles.map((heading) => ({ heading })));
  for (const verse of verses) verse.text = plainText(verse.pieces);
  return verses;
};
