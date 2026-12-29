export const normalizeText = (text: string): string =>
  text
    .normalize("NFC")
    .toLocaleLowerCase("lt")
    .replace(/[\s\p{P}\p{S}]+/gu, " ")
    .trim();

const MARKDOWN_SYNTAX: ReadonlyArray<readonly [pattern: RegExp, replacement: string]> = [
  [/```[\s\S]*?```/g, " "],
  [/!\[[^\]]*\]\([^)]*\)/g, " "],
  [/\[([^\]]*)\]\([^)]*\)/g, "$1"],
  [/^\s{0,3}(?:#{1,6}|>|[-*+]|\d+\.)\s+/gm, ""],
  [/^\s*\|?[\s:|-]+\|?\s*$/gm, " "],
  [/[*_`~|]/g, ""],
  [/<[^>]+>/g, " "],
  [/\s+/g, " "],
];

export const toPlainText = (markdown: string): string =>
  MARKDOWN_SYNTAX.reduce((text, [pattern, value]) => text.replace(pattern, value), markdown).trim();

const ELLIPSIS = "…";

/** Cuts at the last whole sentence, or at the last whole word when the first sentence is too long. */
export const shortenText = (text: string, limit: number): string => {
  if (text.length <= limit) return text;
  const start = text.slice(0, limit);
  const sentence = /^[\s\S]*[.!?](?=\s)/.exec(start)?.[0];
  if (sentence) return `${sentence} ${ELLIPSIS}`;
  const lastSpace = start.lastIndexOf(" ");
  return `${start.slice(0, lastSpace > 0 ? lastSpace : limit).replace(/[\s,;:–-]+$/, "")}${ELLIPSIS}`;
};

const FILE_NAME_LIMIT = 60;

export const toFileName = (title: string, extension: string): string => {
  const slug = title
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .slice(0, FILE_NAME_LIMIT)
    .replace(/^-+|-+$/g, "");
  return `${slug || "ideja"}.${extension}`;
};
