/** Sections that belong to the work process and never to a product description. */
const META_HEADINGS = new Set([
  "klausimai ir atsakymai",
  "klausimai ir sprendimai",
  "priimti sprendimai",
  "sprendimų sąrašas",
  "atviri klausimai",
  "instrukcijos agentui",
  "nurodymai agentui",
  "nurodymai įgyvendintojui",
  "questions and answers",
  "decision list",
  "open questions",
  "instructions for the agent",
  "instructions to the agent",
]);

/** Instructions about how to work, not about what to build. */
const META_LINES: ReadonlyArray<RegExp> = [
  /(?:paklausk\w*|klausk\w*)\s+(?:vartotojo|naudotojo|užsakovo).*(?:teigin|sprendim|variant)/iu,
  /\bask the user\b.*\b(?:statement|decision|option|wins?)\b/iu,
  /\b(?:failas|failai|failų|file|files)\b.*\b\d{2,4}\s*(?:eilu|lines?)/iu,
  /\b(?:clean code|kodo stili\w+|coding[- ]style)\b/iu,
  /^(?:\W*)(?:tu esi|you are)\s.*(?:agentas|agent|programuotojas|developer)\b/iu,
];

/** Phrases that a stranger cannot understand without the discussion. */
const CONTEXT_PHRASES: ReadonlyArray<RegExp> = [
  /\b(?:variantas|varianto|variantą|variante|option|variant)\s+["„“]?[A-D]\b(?!\p{L})/gu,
  /(?<!\p{L})(?:kaip|as)\s+(?:jau\s+)?(?:aptarta|aptarėme|minėta|minėjome|discussed|mentioned|agreed)(?:\s+(?:aukščiau|anksčiau|above|earlier|before))?/giu,
  /(?<!\p{L})(?:aukščiau|anksčiau)\s+(?:minėt|aptart|aprašyt|nurodyt)\p{L}*/giu,
  /(?<!\p{L})(?:pagal|žr\.?)\s+(?:diskusij|pokalb|klausimą\s+nr)\p{L}*/giu,
];

const HEADING = /^(#{1,6})\s+(.*?)\s*#*\s*$/;
const FENCE = /^\s*(?:```|~~~)/;

const headingKey = (text: string): string =>
  text
    .replace(/[*_`:]/g, "")
    .replace(/^\d+[.)]\s*/, "")
    .trim()
    .toLocaleLowerCase("lt");

/** Removes process sections and instructions to the implementer. Code blocks stay as they are. */
export const cleanMetaText = (markdown: string): string => {
  const kept: string[] = [];
  let skippedLevel: number | null = null;
  let isInCode = false;
  for (const line of markdown.split("\n")) {
    const isFence = FENCE.test(line);
    const heading = isInCode ? null : HEADING.exec(line);
    if (heading) {
      const level = heading[1]!.length;
      if (skippedLevel !== null && level <= skippedLevel) skippedLevel = null;
      if (skippedLevel === null && META_HEADINGS.has(headingKey(heading[2]!))) skippedLevel = level;
    }
    const isMeta = !isInCode && META_LINES.some((pattern) => pattern.test(line));
    if (isFence) isInCode = !isInCode;
    if (skippedLevel === null && !isMeta) kept.push(line);
  }
  return kept
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
};

export const findContextPhrases = (markdown: string): string[] => [
  ...new Set(
    CONTEXT_PHRASES.flatMap((pattern) =>
      [...markdown.matchAll(pattern)].map(([match]) => match.trim()),
    ),
  ),
];
