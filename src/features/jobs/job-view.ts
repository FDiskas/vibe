import type { JobLog } from "@/db/rows";
import { isAutomatic } from "@/features/routing/route";
import type { ErrorDescription } from "@/lib/api";
import { JOB_SLOW_AFTER_MS, JOB_STUCK_AFTER_MS } from "@/shared/limits";
import type { JobKind } from "@/shared/statuses";
import { DISMISSED_NOTE, INTERRUPTED_NOTE, SUPERSEDED_NOTE } from "./job-note";

/** Tells why a button that starts the same work does not react. */
export const JOB_BUSY = "Darbas jau vykdomas";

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
  "wording-drift": {
    active: "Amber lygina aprašymo formuluotes",
    name: "Aprašymo formuluočių patikra",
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
  technology: {
    active: "Amber lygina technologijas",
    name: "Technologijų rekomendacija",
  },
};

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

/** Such a job needs nothing from the user: a newer job replaced it, or the user closed it. */
export const isJobSettled = ({ note }: Pick<JobLog, "note">): boolean =>
  note === SUPERSEDED_NOTE || note === DISMISSED_NOTE;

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

const PROBLEM_STATES = new Set<JobView["state"]>(["failed", "stuck", "interrupted"]);
export const isJobProblem = ({ state }: JobView): boolean => PROBLEM_STATES.has(state);

/** The newest job of each kind and target, unless nothing about it is open. */
const newestOpenJobs = (jobs: ReadonlyArray<JobLog>): JobLog[] =>
  [...Map.groupBy(jobs, ({ jobKind, targetId }) => `${jobKind}:${targetId ?? ""}`).values()]
    .flatMap((same) => same.toSorted((a, b) => a.queuedAt.localeCompare(b.queuedAt)).at(-1) ?? [])
    .filter((job) => !isJobSettled(job));

const newestAutomaticJobs = (jobs: ReadonlyArray<JobLog>): JobLog[] =>
  newestOpenJobs(jobs).filter(isAutomatic);

export type JobSignalState = "active" | "problem" | null;

/** What a closed place must tell about its jobs: AI works there, or a job there needs the user. */
export const jobSignalOf = (jobs: ReadonlyArray<JobLog>, now: number): JobSignalState => {
  const views = newestOpenJobs(jobs).map((job) => toJobView(job, now));
  if (views.some(isJobActive)) return "active";
  return views.some(isJobProblem) ? "problem" : null;
};

/** The jobs of the idea itself that run, or that stopped and wait for a decision. */
export const openIdeaJobs = (jobs: ReadonlyArray<JobLog>, now: number): JobLog[] =>
  newestOpenJobs(jobs).filter((job) => {
    const view = toJobView(job, now);
    return job.targetId === null && (isJobActive(view) || isJobProblem(view));
  });

export const countStoppedAutomaticJobs = (jobs: ReadonlyArray<JobLog>): number =>
  newestAutomaticJobs(jobs).filter(({ status }) => status === "failed" || status === "stuck")
    .length;
