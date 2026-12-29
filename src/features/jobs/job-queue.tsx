import { ListTodoIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@/components/ui/popover";
import { useAllRows } from "@/db/queries";
import { useNow } from "@/lib/use-now";
import { ActiveJob } from "./job-status";
import { isJobActive, isJobUnfinished, toJobView } from "./job-view";

/** Every running and waiting AI job of all ideas, each with its own stop button. */
export const JobQueueButton = () => {
  const unfinished = useAllRows("jobLog").filter(isJobUnfinished);
  const ideas = useAllRows("idea");
  const now = useNow(unfinished.length > 0);
  const active = unfinished
    .map((job) => ({ job, view: toJobView(job, now) }))
    .filter(({ view }) => isJobActive(view));
  if (active.length === 0) return null;
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button type="button" variant="ghost" size="icon" aria-label="DI darbų eilė">
          <ListTodoIcon />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        className="max-h-[70vh] w-80 max-w-[calc(100vw-1.5rem)] overflow-y-auto"
      >
        <PopoverTitle>DI darbų eilė</PopoverTitle>
        <ul className="divide-y">
          {active.map(({ job, view }) => (
            <li key={job.id} className="py-2 text-sm">
              <p className="font-medium [overflow-wrap:anywhere]">
                {ideas.find(({ id }) => id === job.ideaId)?.title ?? "Pašalinta idėja"}
              </p>
              <ActiveJob job={job} view={view} now={now} />
            </li>
          ))}
        </ul>
      </PopoverContent>
    </Popover>
  );
};
