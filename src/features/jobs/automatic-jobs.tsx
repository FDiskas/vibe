import type { JobLog } from "@/db/rows";
import { useNow } from "@/lib/use-now";
import { INTERNAL_KINDS } from "@/shared/statuses";
import { JobStatus } from "./job-status";
import { isJobUnfinished, openAutomaticJobs } from "./job-view";

const isInternal = ({ jobKind }: JobLog): boolean => INTERNAL_KINDS.some((k) => k === jobKind);

/**
 * Shows the automatic work that has no other visible place in the idea. An automatic reply
 * shows its status in its own discussion.
 */
export const AutomaticJobs = ({ jobs }: { readonly jobs: ReadonlyArray<JobLog> }) => {
  const now = useNow(jobs.some(isJobUnfinished));
  const open = openAutomaticJobs(jobs, now).filter(isInternal);
  if (open.length === 0) return null;
  return (
    <section aria-label="Automatiniai DI darbai" className="mx-4 grid gap-2 border-b py-2 sm:mx-6">
      {open.map(
        ({ id, jobKind, targetId }) =>
          jobKind !== "replay" && (
            <JobStatus key={id} jobs={jobs} kind={jobKind} targetId={targetId} />
          ),
      )}
    </section>
  );
};
