import type { Token, Tokens } from "marked";

export type Mark = "bold" | "italic" | "strike" | "code" | "link";

/** A stretch of visible text with one look. */
export interface TextRun {
  readonly text: string;
  readonly marks: ReadonlyArray<Mark>;
}

const TOKEN_MARKS: Readonly<Record<string, Mark>> = {
  strong: "bold",
  em: "italic",
  del: "strike",
  link: "link",
  image: "link",
};
const TAG_MARKS: Readonly<Record<string, Mark>> = {
  strong: "bold",
  b: "bold",
  em: "italic",
  i: "italic",
  s: "strike",
  del: "strike",
  code: "code",
  a: "link",
};
const ENTITIES: Readonly<Record<string, string>> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  nbsp: " ",
};
const MAX_CODE_POINT = 0x10ffff;

const decodeEntities = (text: string): string =>
  text
    .replace(/&#(\d{1,7});/g, (source, code: string) =>
      Number(code) <= MAX_CODE_POINT ? String.fromCodePoint(Number(code)) : source,
    )
    .replace(/&(amp|lt|gt|quot|nbsp);/g, (_, name: string) => ENTITIES[name]!);

const withMark = (marks: ReadonlyArray<Mark>, mark: Mark): ReadonlyArray<Mark> =>
  marks.includes(mark) ? marks : [...marks, mark].toSorted();

const hrefOf = (tag: string): string => decodeEntities(/\shref="([^"]*)"/i.exec(tag)?.[1] ?? "");

/** The address is content too: another address behind the same words must show up as a change. */
const addressRun = (href: string, label: string): TextRun[] =>
  href === "" || href.replace(/^mailto:/, "") === label ? [] : [{ text: ` (${href})`, marks: [] }];

interface OpenTag {
  readonly name: string;
  readonly outerMarks: ReadonlyArray<Mark>;
  readonly href: string;
  readonly firstRun: number;
}

const textOfRuns = (runs: ReadonlyArray<TextRun>): string => runs.map(({ text }) => text).join("");

/** Reads the tokens of one block. HTML tags come as separate tokens, so open ones are remembered. */
export const readInline = (
  tokens: ReadonlyArray<Token>,
  outerMarks: ReadonlyArray<Mark> = [],
): TextRun[] => {
  const runs: TextRun[] = [];
  const openTags: OpenTag[] = [];
  let marks = outerMarks;

  const readTag = (tag: string): void => {
    const [, slash, rawName = ""] = /^<(\/?)([a-z][a-z0-9]*)/i.exec(tag) ?? [];
    const name = rawName.toLowerCase();
    if (name === "br") runs.push({ text: "\n", marks });
    const mark = TAG_MARKS[name];
    if (!mark) return;
    if (!slash) {
      openTags.push({ name, outerMarks: marks, href: hrefOf(tag), firstRun: runs.length });
      marks = withMark(marks, mark);
      return;
    }
    const index = openTags.findLastIndex((open) => open.name === name);
    const [open] = index < 0 ? [] : openTags.splice(index);
    if (!open) return;
    marks = open.outerMarks;
    runs.push(...addressRun(open.href, textOfRuns(runs.slice(open.firstRun))));
  };

  const readToken = (token: Token): void => {
    if (token.type === "html") return readTag(token.raw);
    if (token.type === "br") return void runs.push({ text: "\n", marks });
    if (token.type === "checkbox") return;
    if (token.type === "codespan")
      return void runs.push({
        text: (token as Tokens.Codespan).text,
        marks: withMark(marks, "code"),
      });
    const mark = TOKEN_MARKS[token.type];
    const innerMarks = mark ? withMark(marks, mark) : marks;
    const inner =
      "tokens" in token && token.tokens
        ? readInline(token.tokens, innerMarks)
        : [
            {
              text: decodeEntities("text" in token ? String(token.text) : token.raw),
              marks: innerMarks,
            },
          ];
    runs.push(...inner);
    if (token.type === "link" || token.type === "image")
      runs.push(...addressRun((token as Tokens.Link).href, textOfRuns(inner)));
  };

  tokens.forEach(readToken);
  return runs;
};
