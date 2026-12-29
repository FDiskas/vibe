import type { JobLog } from "@/db/rows";
import type { ErrorDescription } from "@/lib/api";
import { JOB_SLOW_AFTER_MS, JOB_STUCK_AFTER_MS } from "@/shared/limits";
import type { JobKind } from "@/shared/statuses";

export const JOB_KIND_LABELS: Record<JobLog["jobKind"], { active: string; name: string }> = {
  replay: { active: "Pakartojama užklausa", name: "Užklausos pakartojimas" },
  embeddings: { active: "Amber lygina sprendimus", name: "Sprendimų panašumas" },
  glossary: { active: "Amber renka terminus", name: "Terminų rinkimas" },
  title: { active: "Amber kuria antraštę", name: "Vidinė antraštė" },
  summary: { active: "Amber trumpina tekstą", name: "Vidinė santrauka" },
  duplicate: { active: "Amber ieško pasikartojimų", name: "Pasikartojimai" },
  topics: { active: "Amber žymi temas", name: "Temų žymėjimas" },
  "image-description": { active: "Amber aprašo vaizdą", name: "Vaizdo aprašymas" },
  "pre-check": { active: "Amber peržiūri pakeitimus", name: "Pirminė patikra" },
  suggestion: { active: "Amber siūlo sprendimą", name: "Siūlomas sprendimas" },
  "idea-discussion": {
    active: "Amber analizuoja idėją",
    name: "Idėjos aptarimas",
  },
  "idea-reply": { active: "Amber rašo atsakymą", name: "Atsakymas apie idėją" },
  "question-batch": { active: "Amber ruošia klausimus", name: "Klausimų rinkinys" },
  "question-generation": {
    active: "Amber ruošia kitą klausimą",
    name: "Klausimo ruošimas",
  },
  "question-reply": {
    active: "Amber rašo atsakymą",
    name: "Atsakymas į komentarą",
  },
  consistency: {
    active: "Amber tikrina prieštaravimus",
    name: "Nuoseklumo patikra",
  },
  "precise-description": {
    active: "Amber ruošia tikslų aprašymą",
    name: "Tikslus aprašymas",
  },
  "export-regeneration": {
    active: "Amber atnaujina eksportą",
    name: "Eksporto atnaujinimas",
  },
  analysis: {
    active: "Amber analizuoja įgyvendinamumą",
    name: "Įgyvendinamumo analizė",
  },
};

/** Marks a job that ended because the browser stopped its background work. */
export const INTERRUPTED_NOTE = "interrupted";

export type JobView =
  | { readonly state: "waiting"; readonly startedAt: number }
  | {
      readonly state: "running";
      readonly startedAt: number;
      readonly isSlow: boolean;
    }
  | { readonly state: "stuck"; readonly elapsedMs: number }
  | { readonly state: "interrupted" }
  | { readonly state: "cancelled" }
  | { readonly state: "failed" }
  | { readonly state: "done" };

/** Tells what the log says. A job of a closed app can stay unfinished, see toJobView. */
export const isJobUnfinished = ({ status }: Pick<JobLog, "status">): boolean =>
  status === "queued" || status === "running";

export const isJobActive = (view: JobView): boolean =>
  view.state === "waiting" || view.state === "running";

/** Shows the real state of a job, also when another device stopped reporting it. */
export const toJobView = (job: JobLog, now: number): JobView => {
  if (job.status === "done" || job.status === "failed" || job.status === "cancelled") {
    return { state: job.status };
  }
  if (job.note === INTERRUPTED_NOTE) return { state: "interrupted" };
  if (job.status === "stuck") {
    return { state: "stuck", elapsedMs: job.durationMs ?? JOB_STUCK_AFTER_MS };
  }
  if (job.status === "queued" || job.startedAt === null) {
    return { state: "waiting", startedAt: Date.parse(job.queuedAt) };
  }
  const startedAt = Date.parse(job.startedAt);
  const elapsedMs = now - startedAt;
  return elapsedMs >= JOB_STUCK_AFTER_MS
    ? { state: "stuck", elapsedMs }
    : { state: "running", startedAt, isSlow: elapsedMs >= JOB_SLOW_AFTER_MS };
};

/** The error that the log kept, already without secrets. */
export const jobErrorOf = ({
  errorName,
  errorMessage,
}: Pick<JobLog, "errorName" | "errorMessage">): ErrorDescription | null =>
  errorMessage ? { name: errorName ?? "Error", message: errorMessage } : null;

export interface ActiveJob {
  readonly kind: JobLog["jobKind"];
  readonly state: "waiting" | "running";
}

/** The job to show when there is place for one: a running job wins over a waiting one. */
export const findActiveJob = (jobs: ReadonlyArray<JobLog>, now: number): ActiveJob | null => {
  const active = jobs.flatMap((job): ActiveJob[] => {
    const { state } = toJobView(job, now);
    return state === "waiting" || state === "running" ? [{ kind: job.jobKind, state }] : [];
  });
  return active.find(({ state }) => state === "running") ?? active[0] ?? null;
};

export const latestJob = (
  jobs: ReadonlyArray<JobLog>,
  kind: JobKind,
  targetId: string | null,
): JobLog | null =>
  jobs
    .filter((job) => job.jobKind === kind && job.targetId === targetId)
    .toSorted((a, b) => a.queuedAt.localeCompare(b.queuedAt))
    .at(-1) ?? null;
