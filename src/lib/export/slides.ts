import { type Block, cleanLine, cleanText, runsText, sectionBlocks } from "./markdown";

// The text of the slide deck of a report (KRB-249), taken from the report as
// written. Each point on a section's slide is the first sentence of one of
// its paragraphs or list items, cut at a word when it is long, so a slide
// never shows a figure the report does not have. The whole text of the
// section goes to the speaker notes.

export const SLIDE_LIMITS = {
  /** Points on the slide of a section. */
  points: 5,
  /** Characters of one point. A longer one is cut at a word and ends with "…". */
  pointChars: 180,
  /** Characters of a slide title. */
  titleChars: 100,
  /** Lines of one "Sommaire" slide. */
  contentsLines: 10,
  /** Characters of a section's text in the speaker notes. */
  notesChars: 20_000,
} as const;

/** The end of a sentence: . ! ? or … before a space and a capital letter or a digit. */
const SENTENCE_END = /[.!?…](?=\s+["«(]?[\p{Lu}\d])/gu;

/** Shorter "sentences" are abbreviations, like "M. Diallo" or "art. 3". */
const MIN_SENTENCE = 25;

/** The first sentence of a text, or the whole text when no sentence ends before its last one. */
export function firstSentence(text: string): string {
  for (const match of text.matchAll(SENTENCE_END)) {
    const end = match.index + 1;
    if (end >= MIN_SENTENCE) return text.slice(0, end);
  }
  return text;
}

/** The text cut at a word before `max` characters and ended with "…", or the text when it fits. */
export function shorten(text: string, max: number): string {
  if (text.length <= max) return text;
  const cut = text.slice(0, max - 1);
  const space = cut.lastIndexOf(" ");
  const kept = space > max / 2 ? cut.slice(0, space) : cut;
  return `${kept.replace(/[\s,;:.]+$/u, "")}…`;
}

type Paragraph = Extract<Block, { type: "paragraph" }>;

function isParagraph(block: Block): block is Paragraph {
  return block.type === "paragraph";
}

/**
 * Up to SLIDE_LIMITS.points short points of a section, in reading order:
 * paragraphs, list items and quoted paragraphs. Headings, tables, code and
 * images only go to the notes.
 */
export function sectionPoints(markdown: string | null): string[] {
  const points: string[] = [];
  const full = () => points.length >= SLIDE_LIMITS.points;
  const add = (block: Paragraph | undefined) => {
    if (!block) return;
    const text = cleanLine(runsText(block.runs));
    if (text) points.push(shorten(firstSentence(text), SLIDE_LIMITS.pointChars));
  };
  const visit = (blocks: readonly Block[]) => {
    for (const block of blocks) {
      if (full()) return;
      if (block.type === "paragraph") add(block);
      else if (block.type === "quote") visit(block.blocks);
      else if (block.type === "list") {
        for (const item of block.items) {
          if (full()) return;
          add(item.blocks.find(isParagraph));
        }
      }
    }
  };
  visit(sectionBlocks(markdown));
  return points;
}

/** The lines of some blocks as plain text, lists and quotes marked at the start of their lines. */
function plainLines(blocks: readonly Block[], prefix: string, lines: string[]) {
  for (const block of blocks) {
    switch (block.type) {
      case "heading":
      case "paragraph": {
        const text = cleanLine(runsText(block.runs));
        if (text) lines.push(prefix + text);
        break;
      }
      case "list":
        block.items.forEach((item, index) => {
          const marker = block.ordered ? `${block.start + index}. ` : "- ";
          const [first, ...rest] = item.blocks;
          if (first && first.type === "paragraph") {
            lines.push(prefix + marker + cleanLine(runsText(first.runs)));
            plainLines(rest, `${prefix}   `, lines);
          } else {
            plainLines(item.blocks, prefix + marker, lines);
          }
        });
        break;
      case "quote":
        plainLines(block.blocks, `${prefix}> `, lines);
        break;
      case "code":
        for (const line of cleanText(block.text).split("\n")) lines.push(prefix + line);
        break;
      case "table":
        for (const row of block.rows)
          lines.push(prefix + row.map((cell) => cleanLine(runsText(cell))).join(" | "));
        break;
      case "image":
        if (block.caption) lines.push(prefix + block.caption);
        break;
      case "rule":
        break;
    }
  }
}

/**
 * The whole text of a section as plain lines, for the speaker notes. Past
 * SLIDE_LIMITS.notesChars it is cut at a line or a word and `cutNote` follows.
 */
export function sectionNotes(markdown: string | null, cutNote: string): string {
  const lines: string[] = [];
  plainLines(sectionBlocks(markdown), "", lines);
  const text = lines.join("\n");
  if (text.length <= SLIDE_LIMITS.notesChars) return text;
  const cut = text.slice(0, SLIDE_LIMITS.notesChars);
  const end = Math.max(cut.lastIndexOf("\n"), cut.lastIndexOf(" "));
  return `${end > 0 ? cut.slice(0, end) : cut}\n${cutNote}`;
}

/** Splits lines into slides of at most `size` lines, one empty slide when there are none. */
export function chunk<T>(items: readonly T[], size: number): T[][] {
  if (items.length === 0) return [[]];
  const chunks: T[][] = [];
  for (let start = 0; start < items.length; start += size) chunks.push(items.slice(start, start + size));
  return chunks;
}
