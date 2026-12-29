import type { Question } from "@/db/rows";
import { normalizeText } from "@/lib/text";

/** The state of the work is known to the app, so a model must not ask for it. */
export const NO_META_QUESTIONS =
  "Never ask what is already decided, or about the status, the progress or a summary of the decisions. The app already knows it.";

const toWords = (text: string): ReadonlySet<string> => new Set(text.split(/\s+/));

/** Words that do not change what a title asks. */
const TITLE_FILLERS = toWords(
  `jau dar dabar iki šiol šiuo metu kol yra buvo dabartinė dabartinis dabartiniai esama visi visų apie dėl mūsų
   the so far already currently current now yet have has been were was are is we our any all about for of until to date`,
);
const THIS_IDEA =
  /(?<!\p{L})(?:ši|šis|šios|šio|šiai|šiam|šią|šį|this) (?:idėj|produkt|projekt|idea|product|project)\p{L}*/gu;

/**
 * Each pattern must cover the whole title. A product can have decisions and states of its own,
 * so "Kas mato sprendimų būseną?" stays a product question.
 */
const META_TITLES: ReadonlyArray<RegExp> = [
  /^(?:kas|ką|kiek) (?:nuspręsta|nusprendėme|nutarta|nutarėme|sutarta|sutarėme|padaryta)$/u,
  /^(?:kokie|kurie) sprendimai(?: priimti| patvirtinti| padaryti)?$/u,
  /^kokius sprendimus (?:priėmėme|priėmėte|priėmei|patvirtinome)$/u,
  /^(?:kiek|kokių) sprendimų (?:priimta|patvirtinta|padaryta)$/u,
  /^ar (?:priimta sprendimų|sprendimai priimti|sprendimų priimta)$/u,
  /^(?:(?:kokia|koks) )?sprendimų (?:būsena|būklė|statusas|eiga|pažanga|progresas|santrauka)$/u,
  /^(?:kokia|koks) (?:būsena|būklė|statusas|eiga|pažanga|progresas)$/u,
  /^(?:būsenos|eigos|pažangos) santrauka$/u,
  /^(?:kokie|kurie) klausimai (?:atsakyti|neatsakyti|liko)$/u,
  /^kiek klausimų (?:atsakyta|neatsakyta|liko)$/u,
  /^what (?:decided|agreed|done|decisions)$/u,
  /^(?:(?:what|which|how many) )?decisions (?:made|taken|confirmed|accepted|finalized|did make)$/u,
  /^(?:what )?decisions? (?:status|state|progress|summary)$/u,
  /^(?:what )?(?:status|state|progress|summary) decisions?$/u,
  /^what (?:status|state|progress)$/u,
  /^(?:what|which|how many) questions (?:answered|unanswered|open|remain|left)$/u,
];

/** A decision made only of these words says that nothing is decided. */
const NOTHING_DECIDED_WORDS = toWords(
  `sprendimų sprendimai sprendimas nepriimta nepriimti nepriimtas nėra priimtų jokių jokie nė vieno vienas
   galutinių galutiniai dar kol kas šiuo metu iki šiol dabar dėl
   no decisions have been were made taken recorded confirmed final yet so far currently at this moment point time for now`,
);
const NEGATION = /(?<!\p{L})(?:nepriimt(?:a|i|as)|nėra|no)(?!\p{L})/u;
/** One missing decision can belong to the product. Only the whole set makes it a status report. */
const ALL_DECISIONS = /(?<!\p{L})(?:sprendimų|sprendimai|nė vieno|nė vienas|decisions)(?!\p{L})/u;

const asksAboutProgress = (title: string): boolean => {
  const core = normalizeText(title)
    .replace(THIS_IDEA, " ")
    .split(" ")
    .filter((word) => word && !TITLE_FILLERS.has(word))
    .join(" ");
  return META_TITLES.some((pattern) => pattern.test(core));
};

const saysNothingIsDecided = (decision: string): boolean => {
  const firstSentence = normalizeText(decision.trim().split(/[.!?;\n]/, 1)[0] ?? "")
    .replace(THIS_IDEA, " ")
    .replace(/^there are /, "")
    .trim();
  return (
    NEGATION.test(firstSentence) &&
    ALL_DECISIONS.test(firstSentence) &&
    firstSentence.split(/\s+/).every((word) => NOTHING_DECIDED_WORDS.has(word))
  );
};

type AskedQuestion = Pick<Question, "title"> & Partial<Pick<Question, "decisionMarkdown">>;

/** True for a question about the work itself. Its answer goes out of date and is no product decision. */
export const isMetaQuestion = ({ title, decisionMarkdown }: AskedQuestion): boolean =>
  asksAboutProgress(title) || saysNothingIsDecided(decisionMarkdown ?? "");

export const productQuestions = <Q extends AskedQuestion>(questions: ReadonlyArray<Q>): Q[] =>
  questions.filter((question) => !isMetaQuestion(question));
