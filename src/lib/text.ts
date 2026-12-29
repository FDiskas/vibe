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
