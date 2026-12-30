import { toPlainText } from "@/components/markdown/plain-text";
import { shortenText } from "@/lib/text";

export interface AnalysisFinding {
  /** Markdown of the heading, or null for the text before the first one. */
  readonly title: string | null;
  readonly bodyMarkdown: string;
  /** The gist in one or two lines. */
  readonly gist: string;
  /** False when the whole text is as short as a gist. */
  readonly hasMore: boolean;
}

const HEADING = /^#{1,4}\s+(.+?)\s*#*$/;
const CODE_FENCE = /^\s*(?:```|~~~)/;
const GIST_CHARS = 220;

const toFinding = (title: string | null, lines: ReadonlyArray<string>): AnalysisFinding => {
  const bodyMarkdown = lines.join("\n").trim();
  const text = toPlainText(bodyMarkdown);
  return {
    title,
    bodyMarkdown,
    gist: shortenText(text, GIST_CHARS),
    hasMore: text.length > GIST_CHARS,
  };
};

/** Splits a report at its headings, so that each finding stands on a short card. */
export const splitReport = (reportMarkdown: string): AnalysisFinding[] => {
  const parts: Array<{ title: string | null; lines: string[] }> = [{ title: null, lines: [] }];
  let isInCode = false;
  for (const line of reportMarkdown.split("\n")) {
    if (CODE_FENCE.test(line)) isInCode = !isInCode;
    const title = isInCode ? undefined : HEADING.exec(line)?.[1];
    if (title) parts.push({ title, lines: [] });
    else parts.at(-1)?.lines.push(line);
  }
  return parts
    .map(({ title, lines }) => toFinding(title, lines))
    .filter(({ bodyMarkdown }) => bodyMarkdown !== "");
};
