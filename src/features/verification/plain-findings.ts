import { toPlainText } from "@/components/markdown/plain-text";

interface PlainFinding {
  readonly title: string;
  readonly detail: string;
  readonly fixPrompt: string;
  readonly isDone: boolean;
}

/** A list line without an indent, a heading, or a tick of a check list starts a new finding. */
const START = /^(?:#{1,6}\s+|(?:[-*+•]|\d{1,3}[.)])\s+)(.+)$/;
const TICK = /^(?:\[(.)\]|([✓✔✅☑✗✘❌☐]))\s*/u;
const DONE_TICKS = new Set(["x", "X", "✓", "✔", "✅", "☑"]);
const FIX = /^\s*(?:[-*+•]\s+)?\**(?:Pataisymas|Kaip taisyti|Fix)\**:\**\s*(.+)$/i;

interface Block {
  title: string;
  lines: string[];
}

const toBlocks = (text: string): Block[] => {
  const lines = text.split(/\r?\n/);
  const hasMarks = lines.some((line) => START.test(line) || TICK.test(line));
  const blocks: Block[] = [];
  for (const line of lines) {
    const title = START.exec(line)?.[1] ?? (TICK.test(line) ? line : undefined);
    // Without any mark each line is a finding of its own.
    if (title !== undefined || (!hasMarks && line.trim() !== ""))
      blocks.push({ title: title ?? line, lines: [] });
    else blocks.at(-1)?.lines.push(line);
  }
  return blocks;
};

const toFinding = ({ title, lines }: Block): PlainFinding => {
  const [mark, box, sign] = TICK.exec(title) ?? [];
  const fixes = lines.flatMap((line) => FIX.exec(line)?.[1] ?? []);
  return {
    title: toPlainText(title.slice(mark?.length ?? 0)),
    detail: lines
      .filter((line) => !FIX.test(line))
      .map((line) => line.trim())
      .join("\n")
      .trim(),
    fixPrompt: fixes.join("\n"),
    isDone: DONE_TICKS.has(box ?? sign ?? ""),
  };
};

/** A person writes the result as a list, so nobody has to know the JSON format. */
export const parsePlainFindings = (text: string): PlainFinding[] =>
  toBlocks(text)
    .map(toFinding)
    .filter(({ title }) => title !== "");
