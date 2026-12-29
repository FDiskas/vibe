import { ChevronDownIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import type { JobLog } from "@/db/rows";

interface ErrorProps {
  readonly job: Pick<JobLog, "errorName" | "errorMessage">;
}

/** The original error of the provider or the browser, already without secrets. */
export const OriginalError = ({ job: { errorName, errorMessage } }: ErrorProps) =>
  errorMessage && (
    <pre className="max-h-60 overflow-auto rounded-md bg-muted p-3 font-mono text-xs break-words whitespace-pre-wrap text-foreground">
      {errorName}: {errorMessage}
    </pre>
  );

export const ErrorDetails = ({ job }: ErrorProps) =>
  job.errorMessage && (
    <Collapsible className="w-full min-w-0">
      <CollapsibleTrigger asChild>
        <Button variant="ghost" className="group -ml-3 text-muted-foreground">
          <ChevronDownIcon className="transition-transform group-data-[state=open]:rotate-180" />
          Išsami priežastis
        </Button>
      </CollapsibleTrigger>
      <CollapsibleContent>
        <OriginalError job={job} />
      </CollapsibleContent>
    </Collapsible>
  );
