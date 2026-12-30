export type Pair = readonly [before: number, after: number];

/** 0 means that the two must not be paired. 1 is the best possible match. */
export type Weigh = (before: number, after: number) => number;

const PERFECT = 1;
/** A larger comparison would freeze the page. Such texts count as replaced, which is still true. */
const MAX_CELLS = 4_000_000;

interface Size {
  readonly before: number;
  readonly after: number;
}

const countPerfect = (limit: number, weighAt: (offset: number) => number): number => {
  let count = 0;
  while (count < limit && weighAt(count) === PERFECT) count += 1;
  return count;
};

/** Finds the pairs with the largest total weight. The table holds the best total of each suffix. */
const alignMiddle = (size: Size, weigh: Weigh): Pair[] => {
  const width = size.after + 1;
  if ((size.before + 1) * width > MAX_CELLS) return [];
  const best = new Float64Array((size.before + 1) * width);
  const bestAt = (i: number, j: number): number => best[i * width + j]!;
  const pairedTotal = (i: number, j: number): number => {
    const weight = weigh(i, j);
    return weight > 0 ? weight + bestAt(i + 1, j + 1) : 0;
  };
  for (let i = size.before - 1; i >= 0; i -= 1) {
    for (let j = size.after - 1; j >= 0; j -= 1) {
      best[i * width + j] = Math.max(pairedTotal(i, j), bestAt(i + 1, j), bestAt(i, j + 1));
    }
  }
  const pairs: Pair[] = [];
  let i = 0;
  let j = 0;
  while (i < size.before && j < size.after) {
    const total = bestAt(i, j);
    if (total === 0) break;
    if (pairedTotal(i, j) === total) {
      pairs.push([i, j]);
      i += 1;
      j += 1;
    } else if (bestAt(i + 1, j) === total) i += 1;
    else j += 1;
  }
  return pairs;
};

/** Pairs two sequences without crossing pairs. Equal ends need no table, so they are paired first. */
export const align = (size: Size, weigh: Weigh): Pair[] => {
  const shortest = Math.min(size.before, size.after);
  const head = countPerfect(shortest, (offset) => weigh(offset, offset));
  const tail = countPerfect(shortest - head, (offset) =>
    weigh(size.before - 1 - offset, size.after - 1 - offset),
  );
  const middle = alignMiddle(
    { before: size.before - head - tail, after: size.after - head - tail },
    (i, j) => weigh(head + i, head + j),
  );
  return [
    ...Array.from({ length: head }, (_, index): Pair => [index, index]),
    ...middle.map(([i, j]): Pair => [head + i, head + j]),
    ...Array.from({ length: tail }, (_, index): Pair => [
      size.before - tail + index,
      size.after - tail + index,
    ]),
  ];
};
