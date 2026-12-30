/** Compares what two statements claim, so that a new wording is not a new claim. */

export const normalizeQuote = (text: string): string =>
  text.normalize("NFC").toLowerCase().replace(/\s+/g, " ").trim();

/** Signs inside a quote can carry its meaning, as in "< 5", so only the edges are ignored. */
const quoteKey = (statement: string): string =>
  normalizeQuote(statement)
    .replace(/^[\s"'„“”.,;:…]+|[\s"'„“”.,;:…]+$/gu, "")
    .trim();

export const isSameQuote = (a: string, b: string): boolean => quoteKey(a) === quoteKey(b);

const toWords = (text: string): ReadonlySet<string> => new Set(text.split(/\s+/));

/** Words that a new wording adds or drops without a change of the claim. */
const FILLERS = toWords(
  `ir bei o bet kad kai kaip tai šis ši šie šios jis ji jie jos yra bus būna būti gali turi per su į iš ant prie pagal dėl apie už nuo iki pat taip pat
   the a an and or of to in on at by for from with via through is are be been was were will can must it its this that these those as`,
);
/** The claim is negative with any of them, and two of them do not cancel each other. */
const NEGATIONS = toWords(
  "ne nėra niekada nei jokių jokios jokio joks jokia be not no never without cannot none",
);
const NEGATED_VERB = /^ne(?=\p{L}{4})/u;
/** They start like a negated verb, but have another meaning. */
const NOT_NEGATED = /^(?:nemokam|nebent|neseniai|network|news|need|nested|negat|neutral)/u;
/** Lithuanian changes the end of a word, so its start stands for the word. */
const STEM_LENGTH = 5;
/** A shorter form still names the same word, as "sync" and "synced" or "min" and "minutės" do. */
const MIN_STEM_LENGTH = 3;

const MIN_LIKENESS = 0.7;
/** One statement can be a shorter quote of the other one. */
const MIN_CONTAINMENT = 0.8;
const MIN_CONTAINED_WORDS = 3;
/** A shorter sentence, for example "Ne.", can be inside a quote by chance. */
const MIN_QUOTED_CHARS = 12;

interface Claim {
  readonly stems: ReadonlySet<string>;
  /** Numbers and comparison signs. A change of any of them changes the claim. */
  readonly amounts: string;
  readonly isNegative: boolean;
}

const claimOf = (statement: string): Claim => {
  const text = normalizeQuote(statement);
  const stems = new Set<string>();
  let isNegative = false;
  for (const word of text.match(/\p{L}+/gu) ?? []) {
    const isNegatedVerb = NEGATED_VERB.test(word) && !NOT_NEGATED.test(word);
    if (NEGATIONS.has(word) || isNegatedVerb) isNegative = true;
    if (NEGATIONS.has(word) || FILLERS.has(word)) continue;
    stems.add((isNegatedVerb ? word.replace(NEGATED_VERB, "") : word).slice(0, STEM_LENGTH));
  }
  const amounts = (text.match(/\d+(?:[.,]\d+)?|[<>≤≥=]/g) ?? [])
    .map((amount) => amount.replace(",", "."))
    .toSorted()
    .join(" ");
  return { stems, amounts, isNegative };
};

const isSameStem = (a: string, b: string): boolean => {
  const [short, long] = a.length <= b.length ? [a, b] : [b, a];
  return short === long || (short.length >= MIN_STEM_LENGTH && long.startsWith(short));
};

const countShared = (a: ReadonlySet<string>, b: ReadonlySet<string>): number => {
  const [small, large] = a.size <= b.size ? [a, b] : [b, a];
  return [...small].filter((stem) => [...large].some((other) => isSameStem(stem, other))).length;
};

/** From 0 to 1: how much of the words two statements share. */
const likenessOf = ({ stems: a }: Claim, { stems: b }: Claim): number =>
  a.size + b.size === 0 ? 0 : (2 * countShared(a, b)) / (a.size + b.size);

const isPartOfOther = ({ stems: a }: Claim, { stems: b }: Claim): boolean => {
  const smaller = Math.min(a.size, b.size);
  return smaller >= MIN_CONTAINED_WORDS && countShared(a, b) / smaller >= MIN_CONTAINMENT;
};

/** True for one claim in two wordings. Other amounts or a negation make another claim. */
export const isSameClaim = (a: string, b: string): boolean => {
  if (isSameQuote(a, b)) return true;
  const [first, second] = [claimOf(a), claimOf(b)];
  if (first.amounts !== second.amounts || first.isNegative !== second.isNegative) return false;
  return likenessOf(first, second) >= MIN_LIKENESS || isPartOfOther(first, second);
};

interface Sentence {
  readonly text: string;
  readonly start: number;
  readonly end: number;
}

const LIST_MARK = /^\s*(?:[-*+]\s+|\d+[.)]\s+)?/;

export const sentencesOf = (text: string): Sentence[] => {
  const sentences: Sentence[] = [];
  let lineStart = 0;
  for (const line of text.split("\n")) {
    const markLength = LIST_MARK.exec(line)?.[0].length ?? 0;
    let start = lineStart + markLength;
    for (const part of line.slice(markLength).split(/(?<=[.!?…]\s)/)) {
      const sentence = part.trimEnd();
      if (/[\p{L}\p{N}]/u.test(sentence))
        sentences.push({ text: sentence, start, end: start + sentence.length });
      start += part.length;
    }
    lineStart += line.length + 1;
  }
  return sentences;
};

/**
 * Finds the whole sentences of the decision that a quote stands for. A model shortens and rewords
 * its quotes, but the sentence behind them stays the same.
 */
export const anchorStatement = (statement: string, decision: string): string => {
  const sentences = sentencesOf(decision);
  const [only] = sentences;
  if (only && sentences.length === 1) return only.text;
  const quote = quoteKey(statement);
  const around = sentences.find(({ text }) => quoteKey(text).includes(quote));
  if (around) return around.text;
  const inside = sentences.filter(({ text }) => {
    const sentence = quoteKey(text);
    return sentence.length >= MIN_QUOTED_CHARS && quote.includes(sentence);
  });
  const [first] = inside;
  const last = inside.at(-1);
  if (first && last) return decision.slice(first.start, last.end);
  const claim = claimOf(statement);
  const [closest] = sentences
    .map((sentence) => ({ sentence, likeness: likenessOf(claim, claimOf(sentence.text)) }))
    .toSorted((a, b) => b.likeness - a.likeness);
  return closest && closest.likeness > 0 ? closest.sentence.text : statement;
};
