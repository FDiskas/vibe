export interface DiffPart {
  readonly kind: "same" | "added" | "removed";
  readonly text: string;
}

const splitLines = (text: string): string[] =>
  text.split("\n").filter((line) => line.trim() !== "");

/** Longest common subsequence lengths for every pair of line suffixes. */
const commonLengths = (before: string[], after: string[]): number[][] => {
  const lengths = Array.from({ length: before.length + 1 }, () =>
    Array.from({ length: after.length + 1 }, () => 0),
  );
  for (let i = before.length - 1; i >= 0; i -= 1) {
    for (let j = after.length - 1; j >= 0; j -= 1) {
      lengths[i]![j] =
        before[i] === after[j]
          ? lengths[i + 1]![j + 1]! + 1
          : Math.max(lengths[i + 1]![j]!, lengths[i]![j + 1]!);
    }
  }
  return lengths;
};

/** Compares two Markdown texts line by line. Empty lines do not count as changes. */
export const diffLines = (beforeText: string, afterText: string): DiffPart[] => {
  const before = splitLines(beforeText);
  const after = splitLines(afterText);
  const lengths = commonLengths(before, after);
  const parts: DiffPart[] = [];
  let i = 0;
  let j = 0;
  while (i < before.length || j < after.length) {
    if (i < before.length && j < after.length && before[i] === after[j]) {
      parts.push({ kind: "same", text: before[i]! });
      i += 1;
      j += 1;
    } else if (
      i < before.length &&
      (j === after.length || lengths[i + 1]![j]! >= lengths[i]![j + 1]!)
    ) {
      parts.push({ kind: "removed", text: before[i]! });
      i += 1;
    } else {
      parts.push({ kind: "added", text: after[j]! });
      j += 1;
    }
  }
  return parts;
};
