import { CircleAlertIcon, Loader2Icon } from "lucide-react";
import type { JobLog } from "@/db/rows";
import { useNow } from "@/lib/use-now";
import { isJobUnfinished, jobSignalOf } from "./job-view";

/** A small mark for a closed place, so work and problems inside it are not lost. */
export const JobSignal = ({ jobs }: { readonly jobs: ReadonlyArray<JobLog> }) => {
  const now = useNow(jobs.some(isJobUnfinished));
  const signal = jobSignalOf(jobs, now);
  if (signal === null) return null;
  return signal === "active" ? (
    <Loader2Icon
      className="size-4 shrink-0 text-primary motion-safe:animate-spin"
      aria-label="DI dirba"
    />
  ) : (
    <CircleAlertIcon className="size-4 shrink-0 text-destructive" aria-label="DI darbas sustojo" />
  );
};
