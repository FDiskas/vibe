import { useState } from "react";
import { Disclosure } from "@/components/disclosure";
import { UnlinkedMarkdown } from "@/components/markdown/inline-markdown";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAllRows } from "@/db/queries";
import type { Idea } from "@/db/rows";
import type { IdeaId } from "@/db/schema";
import { GlossarySection } from "@/features/glossary/glossary-section";
import { JobLogList } from "@/features/jobs/job-log-list";
import { InternalTools } from "@/features/routing/internal-tools";
import { CollapsibleBlock } from "./settings-block";

const useRowsOf = (ideaId: IdeaId) => {
  const isOwn = (row: { readonly ideaId: string | null }): boolean => row.ideaId === ideaId;
  return {
    jobs: useAllRows("jobLog").filter(isOwn),
    questions: useAllRows("question").filter(isOwn),
    attachments: useAllRows("attachment").filter(isOwn),
    glossary: useAllRows("glossaryTerm").filter(isOwn),
  };
};

const Internals = ({ idea }: { readonly idea: Idea }) => {
  const { jobs, questions, attachments, glossary } = useRowsOf(idea.id);
  return (
    <div className="divide-y border-y">
      <Disclosure title="Vidinis kontekstas">
        <InternalTools idea={idea} jobs={jobs} attachments={attachments} questions={questions} />
      </Disclosure>
      <Disclosure title={`Žodynas (${glossary.length})`}>
        <GlossarySection ideaId={idea.id} glossary={glossary} />
      </Disclosure>
      <Disclosure title={`Darbų žurnalas (${jobs.length})`}>
        <JobLogList jobs={jobs} />
      </Disclosure>
    </div>
  );
};

/** What Amber keeps and does for one idea behind the scenes. */
export const IdeaInternals = () => {
  const ideas = useAllRows("idea");
  const [chosenId, setChosenId] = useState<string | null>(null);
  const idea = ideas.find(({ id }) => id === chosenId) ?? ideas[0];
  if (!idea) return null;
  return (
    <CollapsibleBlock
      title="Idėjos vidus"
      summary="Vidinis kontekstas, žodynas ir DI darbų žurnalas"
    >
      <div className="grid max-w-md min-w-0 gap-2">
        <Label htmlFor="internals-idea">Idėja</Label>
        <Select value={idea.id} onValueChange={setChosenId}>
          {/* A long title takes more lines, because nothing else tells the ideas apart. */}
          <SelectTrigger
            id="internals-idea"
            className="min-h-11 w-full min-w-0 text-left whitespace-normal data-[size=default]:h-auto *:data-[slot=select-value]:line-clamp-none"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {ideas.map(({ id, title }) => (
              <SelectItem key={id} value={id}>
                <UnlinkedMarkdown markdown={title} />
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <Internals key={idea.id} idea={idea} />
    </CollapsibleBlock>
  );
};
