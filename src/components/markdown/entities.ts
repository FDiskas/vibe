const ENTITIES: Readonly<Record<string, string>> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  nbsp: " ",
};
const MAX_CODE_POINT = 0x10ffff;

export const decodeEntities = (text: string): string =>
  text
    .replace(/&#(\d{1,7});/g, (source, code: string) =>
      Number(code) <= MAX_CODE_POINT ? String.fromCodePoint(Number(code)) : source,
    )
    .replace(/&(amp|lt|gt|quot|nbsp);/g, (_, name: string) => ENTITIES[name]!);

export const escapeHtml = (text: string): string =>
  text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
