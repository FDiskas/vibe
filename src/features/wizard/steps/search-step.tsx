import { ArrowRightIcon, MessagesSquareIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useEvolu } from "@/db/evolu";
import { moveToReady } from "@/features/automation/settle";
import { AutomationQuestion } from "@/features/automation/automation-question";
import { DISMISSED_NOTE } from "@/features/jobs/job-note";
import { JobStatus } from "@/features/jobs/job-status";
import { OwnQuestionButton } from "@/features/questions/manual-question-dialog";
import { Generate } from "@/features/routing/generate";
import type { JobKind } from "@/shared/statuses";
import { latestQuestionJob } from "../question-path";
import { StepFrame } from "../step-frame";
import { useWizard } from "../use-wizard";

const TITLES = {
  active: "Amber ruošia klausimą",
  problem: "Klausimo paruošti nepavyko",
  untried: "Nuo ko pradėsime?",
  closed: "Visi klausimai atsakyti",
  continues: "Visi klausimai atsakyti",
} as const;

/** No question waits: Amber looks for one, or the user decides how to go on. Never a dead end. */
export const SearchStep = () => {
  const db = useEvolu();
  const { rows, facts, openDiscussion } = useWizard();
  const { idea, jobs } = rows;
  const { search, answered } = facts;
  const job = latestQuestionJob(jobs);
  const isStart = answered.length === 0;
  const isWorking = search === "active";

  /** The user goes on with the answers there are, so the failed search does not come back. */
  const goToDescription = async (): Promise<void> => {
    if (search === "problem" && job) db.update("jobLog", { id: job.id, note: DISMISSED_NOTE });
    await moveToReady(db, idea);
  };

  const goOn = (
    <Button variant={isStart || isWorking ? "ghost" : "default"} onClick={goToDescription}>
      {isStart ? "Tęsti be klausimų" : "Tęsti prie aprašymo"}
      <ArrowRightIcon />
    </Button>
  );
  const ask = (
    <Generate
      kind={isStart ? "question-batch" : "question-generation"}
      ideaId={idea.id}
      label={isStart ? "Gauti pirmą klausimą" : "Ieškoti dar klausimų"}
      primary={isStart}
      disabledReason={null}
    />
  );
  const isAskOffered = !isWorking && search !== "problem" && !(isStart && search === "closed");
  return (
    <StepFrame
      title={isStart && search !== "problem" && !isWorking ? TITLES.untried : TITLES[search]}
      primary={isStart && isAskOffered ? ask : isWorking ? null : goOn}
      secondary={isStart && isAskOffered ? goOn : isWorking ? goOn : isAskOffered && ask}
    >
      {isWorking && (
        <div aria-hidden className="grid gap-2">
          <Skeleton className="h-14 w-full" />
          <Skeleton className="h-14 w-full" />
        </div>
      )}
      {job && job.jobKind !== "replay" && (isWorking || search === "problem") && (
        <JobStatus jobs={jobs} kind={job.jobKind as JobKind} />
      )}
      {!isWorking && (
        <p className="text-sm text-pretty text-muted-foreground">
          {isStart
            ? "Amber užduos po vieną klausimą su paruoštais variantais. Jums užteks pasirinkti."
            : "Iš atsakymų Amber parašys tikslų aprašymą. Galite ir paprašyti dar klausimų."}
        </p>
      )}
      <div className="flex flex-wrap items-start gap-x-4">
        <Button variant="link" className="px-0 text-muted-foreground" onClick={openDiscussion}>
          <MessagesSquareIcon />
          Pirma aptarti su Amber
        </Button>
        <OwnQuestionButton ideaId={idea.id} />
      </div>
      <AutomationQuestion />
    </StepFrame>
  );
};
