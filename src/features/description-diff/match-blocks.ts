import { align, type Pair } from "./align";
import type { Block } from "./blocks";

export interface BlockMatches {
  /** Blocks that kept their order. The pairs do not cross. */
  readonly kept: ReadonlyArray<Pair>;
  /** Blocks that went to another place, as an old index by its new index. */
  readonly moved: ReadonlyMap<number, number>;
}

/** Below this share of common words two paragraphs are different texts, not two versions of one. */
const SAME_PLACE_SIMILARITY = 0.25;
/** A paragraph in another place needs much more in common before it counts as the same one. */
const MOVED_SIMILARITY = 0.6;

type WordCounts = ReadonlyMap<string, number>;

const countWords = ({ words }: Block): WordCounts => {
  const counts = new Map<string, number>();
  for (const { text, isCounted } of words)
    if (isCounted) counts.set(text, (counts.get(text) ?? 0) + 1);
  return counts;
};

const sum = (counts: WordCounts): number =>
  counts.values().reduce((total, count) => total + count, 0);

/** The share of common words: 0 for nothing in common, 1 for the same words. */
const compareCounts = (first: WordCounts, second: WordCounts): number => {
  const total = sum(first) + sum(second);
  if (total === 0) return 0;
  const common = first
    .entries()
    .reduce((shared, [word, count]) => shared + Math.min(count, second.get(word) ?? 0), 0);
  return (2 * common) / total;
};

interface Gap {
  readonly before: Pair;
  readonly after: Pair;
}

/** The stretches between the pairs, as start and end on each side. */
const gapsBetween = (pairs: ReadonlyArray<Pair>, end: Pair): Gap[] => {
  const starts: Pair[] = [[0, 0], ...pairs.map(([i, j]): Pair => [i + 1, j + 1])];
  const ends: Pair[] = [...pairs, end];
  return starts.map(([i, j], index) => ({
    before: [i, ends[index]![0]],
    after: [j, ends[index]![1]],
  }));
};

const range = ([start, end]: Pair): number[] =>
  Array.from({ length: end - start }, (_, offset) => start + offset);

const findExactMoves = (
  before: ReadonlyArray<Block>,
  after: ReadonlyArray<Block>,
  same: ReadonlyArray<Pair>,
): Map<number, number> => {
  const usedBefore = new Set(same.map(([i]) => i));
  const usedAfter = new Set(same.map(([, j]) => j));
  const freeByText = Map.groupBy(
    before.keys().filter((i) => !usedBefore.has(i)),
    (i) => before[i]!.text,
  );
  const moved = new Map<number, number>();
  after.forEach(({ text }, j) => {
    const source = usedAfter.has(j) ? undefined : freeByText.get(text)?.shift();
    if (source !== undefined) moved.set(j, source);
  });
  return moved;
};

/**
 * Decides which old block became which new block. Equal texts go first, in place and then moved,
 * so a rewritten paragraph never takes the partner of an untouched one.
 */
export const matchBlocks = (
  before: ReadonlyArray<Block>,
  after: ReadonlyArray<Block>,
): BlockMatches => {
  const same = align({ before: before.length, after: after.length }, (i, j) =>
    before[i]!.text === after[j]!.text ? 1 : 0,
  );
  const moved = findExactMoves(before, after, same);
  const movedSources = new Set(moved.values());
  const beforeCounts = before.map(countWords);
  const afterCounts = after.map(countWords);
  const similarity = (i: number, j: number): number =>
    compareCounts(beforeCounts[i]!, afterCounts[j]!);

  const rewritten = gapsBetween(same, [before.length, after.length]).flatMap((gap) => {
    const oldOnes = range(gap.before).filter((i) => !movedSources.has(i));
    const newOnes = range(gap.after).filter((j) => !moved.has(j));
    const pairs = align({ before: oldOnes.length, after: newOnes.length }, (i, j) => {
      const share = similarity(oldOnes[i]!, newOnes[j]!);
      return share >= SAME_PLACE_SIMILARITY ? share : 0;
    });
    return pairs.map(([i, j]): Pair => [oldOnes[i]!, newOnes[j]!]);
  });
  const kept = [...same, ...rewritten].toSorted(([first], [second]) => first - second);

  const usedBefore = new Set([...kept.map(([i]) => i), ...movedSources]);
  const usedAfter = new Set([...kept.map(([, j]) => j), ...moved.keys()]);
  const candidates = after
    .keys()
    .filter((j) => !usedAfter.has(j))
    .flatMap((j) =>
      before
        .keys()
        .filter((i) => !usedBefore.has(i))
        .map((i) => ({ i, j, share: similarity(i, j) })),
    )
    .filter(({ share }) => share >= MOVED_SIMILARITY)
    .toArray()
    .toSorted((first, second) => second.share - first.share);
  for (const { i, j } of candidates) {
    if (usedBefore.has(i) || usedAfter.has(j)) continue;
    usedBefore.add(i);
    usedAfter.add(j);
    moved.set(j, i);
  }
  return { kept, moved };
};
