import { Lexer, type Token, type Tokens } from "marked";
import { MARKDOWN_OPTIONS } from "@/components/markdown/markdown-options";
import { type BlockFormat, type BlockShape, PLAIN_FORMAT } from "./block-format";
import { readInline, type TextRun } from "./inline-text";
import { splitWords, type Word } from "./words";

/** One paragraph, heading, list item, table row or line of code. */
export interface Block {
  readonly format: BlockFormat;
  /** The sign of a list item, such as "•" or "3.". A shifted number alone is not a change. */
  readonly marker: string;
  readonly words: ReadonlyArray<Word>;
  /** The words without their look. Two blocks with the same text differ only in formatting. */
  readonly text: string;
}

const RULE_RUNS: ReadonlyArray<TextRun> = [{ text: "―――", marks: [] }];
const CELL_SEPARATOR: TextRun = { text: " | ", marks: [] };

const toBlocks = (format: BlockFormat, runs: ReadonlyArray<TextRun>): Block[] => {
  const words = splitWords(runs, { keepsSpaces: format.shape === "code" });
  return words.length === 0
    ? []
    : [{ format, marker: "", words, text: words.map(({ text }) => text).join(" ") }];
};

const itemShape = (list: Tokens.List, item: Tokens.ListItem): BlockShape => {
  if (item.task) return item.checked ? "done-task" : "task";
  return list.ordered ? "numbered" : "bullet";
};

const MARKERS: Readonly<Partial<Record<BlockShape, string>>> = {
  bullet: "•",
  task: "☐",
  "done-task": "☑",
};

/** The marker belongs to the first text of an item. Everything under it stands one step deeper. */
const readItem = (list: Tokens.List, index: number, outer: BlockFormat): Block[] => {
  const item = list.items[index]!;
  const inner = { ...outer, indent: outer.indent + 1 };
  const [first, ...rest] = item.tokens.filter(({ type }) => type !== "checkbox");
  if (!first) return [];
  const isText = first.type === "text" || first.type === "paragraph";
  const shape = itemShape(list, item);
  const marker = MARKERS[shape] ?? `${Number(list.start || 1) + index}.`;
  return [
    ...(isText
      ? readToken(first, { ...outer, shape }).map((block) => ({ ...block, marker }))
      : readToken(first, inner)),
    ...rest.flatMap((token) => readToken(token, inner)),
  ];
};

const readRow = (cells: ReadonlyArray<Tokens.TableCell>, format: BlockFormat): Block[] =>
  toBlocks(
    format,
    cells.flatMap(({ tokens }, index) => [
      ...(index === 0 ? [] : [CELL_SEPARATOR]),
      ...readInline(tokens),
    ]),
  );

const readTable = ({ header, rows, align }: Tokens.Table, outer: BlockFormat): Block[] => [
  ...readRow(header, {
    ...outer,
    shape: "table-header",
    alignment: align.map((side) => side ?? "").join("|"),
  }),
  ...rows.flatMap((row) => readRow(row, { ...outer, shape: "table-row" })),
];

const HTML_BLOCK = /^\s*<(p|h[1-6])(?:\s+align="(\w+)")?\s*>([\s\S]*)<\/\1>\s*$/i;

/** The editor saves an aligned paragraph or heading as HTML. Other HTML keeps only its text. */
const readHtml = (html: string, outer: BlockFormat): Block[] => {
  const [, tag, alignment = "", inner = html] = HTML_BLOCK.exec(html) ?? [];
  const level = tag?.toLowerCase().startsWith("h") ? Number(tag[1]) : 0;
  const format: BlockFormat = {
    ...outer,
    alignment,
    level,
    shape: level > 0 ? "heading" : outer.shape,
  };
  return toBlocks(format, readInline(Lexer.lexInline(inner.trim(), MARKDOWN_OPTIONS)));
};

function readToken(token: Token, format: BlockFormat): Block[] {
  switch (token.type) {
    case "space":
    case "def":
      return [];
    case "heading":
      return toBlocks(
        { ...format, shape: "heading", level: (token as Tokens.Heading).depth },
        readInline((token as Tokens.Heading).tokens),
      );
    case "list": {
      const list = token as Tokens.List;
      return list.items.flatMap((_, index) => readItem(list, index, format));
    }
    case "blockquote":
      return (token as Tokens.Blockquote).tokens.flatMap((inner) =>
        readToken(inner, { ...format, quoteDepth: format.quoteDepth + 1 }),
      );
    case "table":
      return readTable(token as Tokens.Table, format);
    case "code":
      return (token as Tokens.Code).text
        .split("\n")
        .flatMap((line) => toBlocks({ ...format, shape: "code" }, [{ text: line, marks: [] }]));
    case "hr":
      return toBlocks({ ...format, shape: "rule" }, RULE_RUNS);
    case "html":
      return readHtml((token as Tokens.HTML).text, format);
    default:
      return toBlocks(
        format,
        readInline("tokens" in token && token.tokens ? token.tokens : [token]),
      );
  }
}

export const readBlocks = (markdown: string): Block[] =>
  Lexer.lex(markdown, MARKDOWN_OPTIONS).flatMap((token) => readToken(token, PLAIN_FORMAT));
