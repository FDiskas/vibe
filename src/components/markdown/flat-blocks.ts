import type { RendererObject, Tokens } from "marked";

const CELL_SEPARATOR = " · ";

interface FlatStyle {
  /** Stands between two blocks. */
  readonly lineBreak: string;
  readonly quoteMark: string;
  readonly itemMark: (list: Tokens.List, index: number) => string;
}

type FlatBlocks = Pick<
  RendererObject<string, string>,
  "blockquote" | "heading" | "hr" | "list" | "paragraph" | "table"
>;

/** Turns headings, lists, quotes and tables into lines of text, for places without room for blocks. */
export const flatBlocks = ({ lineBreak, quoteMark, itemMark }: FlatStyle): FlatBlocks => ({
  heading({ tokens }) {
    return this.parser.parseInline(tokens) + lineBreak;
  },
  paragraph({ tokens }) {
    return this.parser.parseInline(tokens) + lineBreak;
  },
  blockquote({ tokens }) {
    return quoteMark + this.parser.parse(tokens) + lineBreak;
  },
  list(list) {
    const items = list.items.map(
      ({ tokens }, index) => itemMark(list, index) + this.parser.parse(tokens) + lineBreak,
    );
    return lineBreak + items.join("");
  },
  table({ header, rows }) {
    return [header, ...rows]
      .map((cells) => cells.map(({ tokens }) => this.parser.parseInline(tokens)))
      .map((cells) => cells.join(CELL_SEPARATOR) + lineBreak)
      .join("");
  },
  hr: () => lineBreak,
});
