import { CircleStopIcon } from "lucide-react";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import { useEvolu } from "@/db/evolu";
import { useAllRows } from "@/db/queries";
import { recoverFromCrash } from "@/features/local/model-failure";
import { useNow } from "@/lib/use-now";
import { notifyInfo } from "@/lib/notify";
import { cancelJobs, superviseJobs } from "./job-runner";
import { isJobActive, isJobUnfinished, toJobView } from "./job-view";

/** Continues jobs after a reload. It is a component of its own, so a job does not render the page. */
export const JobSupervisor = () => {
  const db = useEvolu();
  const jobs = useAllRows("jobLog");
  useEffect(() => {
    void recoverFromCrash();
    superviseJobs(db, jobs);
  }, [db, jobs]);
  return null;
};

/** Visible only while AI works. It stops the jobs of all ideas, also those of other devices. */
export const StopAllJobsButton = ({ className }: { readonly className: string }) => {
  const db = useEvolu();
  const unfinished = useAllRows("jobLog").filter(isJobUnfinished);
  const now = useNow(unfinished.length > 0);
  const active = unfinished.filter((job) => isJobActive(toJobView(job, now)));
  if (active.length === 0) return null;

  const stopAll = (): void => {
    cancelJobs(db, active);
    notifyInfo("DI darbai sustabdyti", {
      description: "Kiekvieną galite paleisti iš naujo idėjos lange.",
    });
  };
  return (
    <Button
      type="button"
      variant="outline"
      className={className}
      aria-label={`Sustabdyti visus DI darbus (${active.length})`}
      onClick={stopAll}
    >
      <CircleStopIcon />
      <span className="tabular-nums">Sustabdyti ({active.length})</span>
    </Button>
  );
};
