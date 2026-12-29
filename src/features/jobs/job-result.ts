import type { JobLog } from "@/db/rows";
import type { JobKind } from "@/shared/statuses";
import { foundIn } from "./job-note";

interface ResultText {
  readonly finished: string;
  readonly none: string;
}

/** The jobs whose result can be empty, or lies in a place that the user does not see. */
const RESULT_TEXTS: Partial<Record<JobLog["jobKind"], ResultText>> = {
  embeddings: { finished: "Sprendimų palyginimas baigtas", none: "panašių sprendimų nerasta" },
  glossary: { finished: "Terminų rinkimas baigtas", none: "naujų terminų nerasta" },
  title: { finished: "Vidinės antraštės kūrimas baigtas", none: "antraštė nepasiūlyta" },
  summary: { finished: "Vidinės santraukos kūrimas baigtas", none: "nėra ko trumpinti" },
  duplicate: { finished: "Pasikartojimų paieška baigta", none: "pasikartojimų nerasta" },
  topics: { finished: "Temų žymėjimas baigtas", none: "temų nerasta" },
  "image-description": { finished: "Vaizdo aprašymas baigtas", none: "faktų vaizde nerasta" },
  "pre-check": { finished: "Pirminė patikra baigta", none: "galimų neatitikimų nerasta" },
  "question-batch": { finished: "Klausimų ruošimas baigtas", none: "naujų klausimų nėra" },
  "question-generation": { finished: "Klausimo ruošimas baigtas", none: "naujų klausimų nėra" },
  consistency: { finished: "Prieštaravimų patikra baigta", none: "prieštaravimų nerasta" },
  technology: { finished: "Technologijų palyginimas baigtas", none: "naujų pasiūlymų nėra" },
} satisfies Partial<Record<JobKind, ResultText>>;

/** Says that a job is done, or null when its result is already plain to see. */
export const describeResult = ({ jobKind, note }: JobLog): string | null => {
  const text = RESULT_TEXTS[jobKind];
  const found = foundIn(note);
  if (!text || found === null) return null;
  return `${text.finished}: ${found === 0 ? text.none : `rasta ${found}`}`;
};
