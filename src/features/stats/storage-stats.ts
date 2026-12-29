import type { Attachment, Idea, JobLog } from "@/db/rows";
import { STORAGE_WARNING_RATIO } from "@/shared/limits";
import { JOB_KINDS } from "@/shared/statuses";

type StoredFile = Pick<Attachment, "ideaId" | "sha256" | "byteSize">;

/** Equal files share their content, so each one counts once. */
export const sumUniqueBytes = (files: ReadonlyArray<StoredFile>): number => {
  const sizes = new Map(files.map(({ sha256, byteSize }) => [sha256, byteSize]));
  return [...sizes.values()].reduce((sum, size) => sum + size, 0);
};

export interface IdeaBytes {
  readonly ideaId: string;
  readonly title: string;
  readonly bytes: number;
}

export const bytesPerIdea = (
  files: ReadonlyArray<StoredFile>,
  ideas: ReadonlyArray<Pick<Idea, "id" | "title">>,
): IdeaBytes[] => {
  const titles = new Map<string, string>(ideas.map(({ id, title }) => [id, title]));
  const groups = Map.groupBy(files, ({ ideaId }) => ideaId);
  return [...groups]
    .map(([ideaId, group]) => ({
      ideaId,
      title: titles.get(ideaId) ?? "Ištrinta idėja",
      bytes: sumUniqueBytes(group),
    }))
    .toSorted((a, b) => b.bytes - a.bytes);
};

export const largestFiles = <File extends Pick<Attachment, "byteSize" | "ownerKind">>(
  files: ReadonlyArray<File>,
  limit: number,
): File[] =>
  files
    .filter(({ ownerKind }) => ownerKind !== "thumbnail")
    .toSorted((a, b) => b.byteSize - a.byteSize)
    .slice(0, limit);

export interface QuotaUsage {
  readonly usedBytes: number;
  readonly quotaBytes: number;
  readonly ratio: number;
  readonly isNearLimit: boolean;
}

export const toQuotaUsage = ({ usage = 0, quota = 0 }: StorageEstimate): QuotaUsage => {
  const ratio = quota > 0 ? usage / quota : 0;
  return {
    usedBytes: usage,
    quotaBytes: quota,
    ratio,
    isNearLimit: ratio > STORAGE_WARNING_RATIO,
  };
};

/** What the browser keeps besides the database. Its estimate can lag behind the real size. */
export const otherBytes = (usedBytes: number, databaseBytes: number): number =>
  Math.max(0, usedBytes - databaseBytes);

const VISIBLE_ID_CHARS = 4;

export const maskAccountId = (id: string): string => `${id.slice(0, VISIBLE_ID_CHARS)}••••••••`;

export interface JobStats {
  readonly kind: JobLog["jobKind"];
  readonly runs: number;
  readonly failures: number;
  readonly averageDurationMs: number | null;
  readonly contextChars: number;
}

type FinishedJob = Pick<JobLog, "jobKind" | "status" | "durationMs" | "contextChars">;

const summarizeJobs = (kind: JobLog["jobKind"], jobs: ReadonlyArray<FinishedJob>): JobStats => {
  const durations = jobs.flatMap(({ durationMs }) => (durationMs === null ? [] : [durationMs]));
  return {
    kind,
    runs: jobs.length,
    failures: jobs.filter(({ status }) => status === "failed" || status === "stuck").length,
    averageDurationMs:
      durations.length > 0
        ? durations.reduce((sum, value) => sum + value, 0) / durations.length
        : null,
    contextChars: jobs.reduce((sum, { contextChars }) => sum + (contextChars ?? 0), 0),
  };
};

export const jobStatsByKind = (jobs: ReadonlyArray<FinishedJob>): JobStats[] =>
  ([...JOB_KINDS, "replay"] as const)
    .map((kind) =>
      summarizeJobs(
        kind,
        jobs.filter(({ jobKind }) => jobKind === kind),
      ),
    )
    .filter(({ runs }) => runs > 0);
