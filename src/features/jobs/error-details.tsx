import { ChevronDownIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import type { JobLog } from "@/db/rows";

/** The real error, already without secrets. */
export const ErrorDetails = ({ job: { errorName, errorMessage } }: { readonly job: JobLog }) =>
  errorMessage && (
    <Collapsible className="w-full min-w-0">
      <CollapsibleTrigger asChild>
        <Button variant="ghost" className="group -ml-3 text-muted-foreground">
          <ChevronDownIcon className="transition-transform group-data-[state=open]:rotate-180" />
          Išsami priežastis
        </Button>
      </CollapsibleTrigger>
      <CollapsibleContent>
        <pre className="max-h-60 overflow-auto rounded-md bg-muted p-3 font-mono text-xs break-words whitespace-pre-wrap text-foreground">
          {errorName}: {errorMessage}
        </pre>
      </CollapsibleContent>
    </Collapsible>
  );
