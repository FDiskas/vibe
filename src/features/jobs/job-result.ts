import type { JobLog } from "@/db/rows";
import { checkRecordOf } from "@/features/consistency/check-record";
import type { JobKind } from "@/shared/statuses";
import { foundIn } from "./job-note";

interface ResultText {
  readonly finished: string;
  readonly none: string;
  /** Replaces the count where the user asked for no number. */
  readonly some?: string;
}

/** The jobs whose result can be empty, or lies in a place that the user does not see. */
const RESULT_TEXTS: Partial<Record<JobLog["jobKind"], ResultText>> = {
  embeddings: { finished: "Sprendimų palyginimas baigtas", none: "panašių sprendimų nerasta" },
  glossary: { finished: "Terminų rinkimas baigtas", none: "naujų terminų nerasta" },
  title: {
    finished: "Pavadinimas",
    none: "paliktas jūsų",
    some: "sugalvotas, galite jį pakeisti",
  },
  summary: { finished: "Vidinės santraukos kūrimas baigtas", none: "nėra ko trumpinti" },
  duplicate: { finished: "Pasikartojimų paieška baigta", none: "pasikartojimų nerasta" },
  topics: { finished: "Temų žymėjimas baigtas", none: "temų nerasta" },
  "image-description": { finished: "Vaizdo aprašymas baigtas", none: "faktų vaizde nerasta" },
  "pre-check": { finished: "Pirminė patikra baigta", none: "galimų neatitikimų nerasta" },
  "question-batch": { finished: "Klausimų ruošimas baigtas", none: "naujų klausimų nėra" },
  "question-generation": {
    finished: "Klausimo ruošimas baigtas",
    none: "naujų klausimų nėra",
    some: "yra naujas klausimas",
  },
  consistency: { finished: "Prieštaravimų patikra baigta", none: "prieštaravimų nerasta" },
  "wording-drift": { finished: "Formuluočių patikra baigta", none: "skirtumų nerasta" },
  technology: { finished: "Technologijų palyginimas baigtas", none: "naujų pasiūlymų nėra" },
} satisfies Partial<Record<JobKind, ResultText>>;

/** Says that a job is done, or null when its result is already plain to see. */
export const describeResult = (job: JobLog): string | null => {
  const { jobKind, note } = job;
  const text = RESULT_TEXTS[jobKind];
  const found = foundIn(note);
  if (!text || found === null) return null;
  const record = checkRecordOf(job);
  const toVerify = record?.check === "contradictions" ? record.toVerify : 0;
  const result = found === 0 ? text.none : (text.some ?? `rasta ${found}`);
  return `${text.finished}: ${result}${toVerify > 0 ? `, patikrinti patiems: ${toVerify}` : ""}`;
};
