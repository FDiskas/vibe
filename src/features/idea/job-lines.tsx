import { useState } from "react";
import type { JobLog } from "@/db/rows";
import { nowIso } from "@/db/values";
import { describeResult } from "@/features/jobs/job-result";
import { JobStatus } from "@/features/jobs/job-status";
import { isJobSettled, isJobUnfinished, openIdeaJobs } from "@/features/jobs/job-view";
import { useNow } from "@/lib/use-now";

/** The newest result that came while the screen is open. Older results are in the job log. */
const newestResult = (jobs: ReadonlyArray<JobLog>, openedAt: string): JobLog | undefined =>
  jobs
    .filter(
      (job) =>
        job.targetId === null &&
        job.status === "done" &&
        !isJobSettled(job) &&
        (job.finishedAt ?? "") > openedAt &&
        describeResult(job) !== null,
    )
    .toSorted((a, b) => (a.finishedAt ?? "").localeCompare(b.finishedAt ?? ""))
    .at(-1);

/** One status line for each job of the idea that runs or needs the user. */
export const JobLines = ({ jobs }: { readonly jobs: ReadonlyArray<JobLog> }) => {
  const now = useNow(jobs.some(isJobUnfinished));
  const [openedAt] = useState(nowIso);
  const open = openIdeaJobs(jobs, now);
  const result = newestResult(jobs, openedAt);
  // The export shows the state of its own job.
  const shown = [...open, ...(result && open.length === 0 ? [result] : [])].filter(
    ({ jobKind }) => jobKind !== "export-regeneration",
  );
  if (shown.length === 0) return null;
  return (
    <section
      aria-label="DI darbai"
      className="grid max-h-[40dvh] gap-2 overflow-y-auto px-4 pt-2 sm:px-6"
    >
      {shown.map(
        ({ id, jobKind }) =>
          jobKind !== "replay" && <JobStatus key={id} jobs={jobs} kind={jobKind} />,
      )}
    </section>
  );
};
