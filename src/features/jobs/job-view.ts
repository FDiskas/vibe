import type { JobLog } from "@/db/rows";
import { JOB_SLOW_AFTER_MS, JOB_STUCK_AFTER_MS } from "@/shared/limits";
import type { JobKind } from "@/shared/statuses";

export const JOB_KIND_LABELS: Record<JobKind, { active: string; name: string }> = {
  "idea-discussion": {
    active: "Amber analizuoja idėją",
    name: "Idėjos aptarimas",
  },
  "idea-reply": { active: "Amber rašo atsakymą", name: "Atsakymas apie idėją" },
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

/** Marks a job that ended because its page closed or reloaded. */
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
  | { readonly state: "failed" }
  | { readonly state: "done" };

export const isJobActive = (view: JobView): boolean =>
  view.state === "waiting" || view.state === "running";

/** Shows the real state of a job, also when another device stopped reporting it. */
export const toJobView = (job: JobLog, now: number): JobView => {
  if (job.status === "done" || job.status === "failed") return { state: job.status };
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

export const latestJob = (
  jobs: ReadonlyArray<JobLog>,
  kind: JobKind,
  targetId: string | null,
): JobLog | null =>
  jobs
    .filter((job) => job.jobKind === kind && job.targetId === targetId)
    .toSorted((a, b) => a.queuedAt.localeCompare(b.queuedAt))
    .at(-1) ?? null;
