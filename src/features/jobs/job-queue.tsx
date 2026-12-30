import { ListTodoIcon } from "lucide-react";
import { useState } from "react";
import { HEADER_ITEM } from "@/app/header-item";
import { InlineMarkdown } from "@/components/markdown/inline-markdown";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@/components/ui/popover";
import { useAllRows } from "@/db/queries";
import { useNow } from "@/lib/use-now";
import { ActiveJob } from "./job-status";
import { isJobActive, isJobUnfinished, toJobView } from "./job-view";
import { StopAllJobsButton } from "./stop-all-jobs";

/** Every running and waiting AI job of all ideas, each with its own stop button. */
export const JobQueueButton = () => {
  const unfinished = useAllRows("jobLog").filter(isJobUnfinished);
  const ideas = useAllRows("idea");
  const now = useNow(unfinished.length > 0);
  const [isOpen, setIsOpen] = useState(false);
  const active = unfinished
    .map((job) => ({ job, view: toJobView(job, now) }))
    .filter(({ view }) => isJobActive(view));
  // Between two jobs the list is empty for a moment, and an open window must not close then.
  if (active.length === 0 && !isOpen) return null;
  return (
    <Popover open={isOpen} onOpenChange={setIsOpen}>
      <PopoverTrigger asChild>
        <Button type="button" variant="ghost" className={HEADER_ITEM}>
          <ListTodoIcon />
          DI darbai
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        className="max-h-[70vh] w-80 max-w-[calc(100vw-1.5rem)] overflow-y-auto"
      >
        <PopoverTitle>DI darbų eilė</PopoverTitle>
        {active.length === 0 && (
          <p className="py-2 text-sm text-muted-foreground">Visi darbai baigti.</p>
        )}
        <ul className="divide-y">
          {active.map(({ job, view }) => (
            <li key={job.id} className="py-2 text-sm">
              <p className="font-medium [overflow-wrap:anywhere]">
                <InlineMarkdown
                  markdown={ideas.find(({ id }) => id === job.ideaId)?.title ?? "Pašalinta idėja"}
                />
              </p>
              <ActiveJob job={job} view={view} now={now} />
            </li>
          ))}
        </ul>
        {active.length > 1 && <StopAllJobsButton className="mt-1 w-full sm:hidden" />}
      </PopoverContent>
    </Popover>
  );
};
