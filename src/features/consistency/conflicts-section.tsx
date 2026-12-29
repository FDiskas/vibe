import { CheckIcon, CircleHelpIcon, ShieldCheckIcon, TriangleAlertIcon, XIcon } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { useEvolu } from "@/db/evolu";
import type { Conflict, GlossaryTerm, Idea, JobLog, Question } from "@/db/rows";
import { useRequestJob } from "@/features/ai/use-request-job";
import { JobStatus, useJob } from "@/features/jobs/job-status";
import { notifyWithUndo } from "@/lib/notify";
import { setConflictStatus } from "./conflict-store";
import { parseSource } from "./consistency-context";
import { consistencyStateOf, type ConsistencyState } from "./consistency-freshness";
import { chooseWinner, turnIntoQuestion } from "./resolve-conflict";

const NO_CONFLICT_TITLES: Record<ConsistencyState, string> = {
  unchecked: "Prieštaravimai dar netikrinti. Patikrą paleidžiate patys",
  outdated: "Nuo paskutinės patikros idėja keitėsi. Patikrinkite iš naujo",
  fresh: "Atvirų prieštaravimų nėra",
};

interface ConflictsSectionProps {
  readonly idea: Idea;
  readonly conflicts: ReadonlyArray<Conflict>;
  readonly questions: ReadonlyArray<Question>;
  readonly glossary: ReadonlyArray<GlossaryTerm>;
  readonly jobs: ReadonlyArray<JobLog>;
}

const useSourceNames =
  ({ questions, glossary }: Pick<ConflictsSectionProps, "questions" | "glossary">) =>
  (source: string): string => {
    const parsed = parseSource(source);
    switch (parsed.kind) {
      case "description":
        return "Aprašymas";
      case "question":
        return `Klausimas „${questions.find(({ id }) => id === parsed.id)?.title ?? "pašalintas"}“`;
      case "glossary":
        return `Žodynas „${glossary.find(({ id }) => id === parsed.id)?.term ?? "pašalintas"}“`;
      case "unknown":
        return "Nežinomas šaltinis";
    }
  };

export const ConflictsSection = (props: ConflictsSectionProps) => {
  const { idea, conflicts, questions, glossary, jobs } = props;
  const db = useEvolu();
  const requestJob = useRequestJob();
  const nameSource = useSourceNames(props);
  // Older checks were started by one question, but each check covers the whole idea.
  const checks = jobs
    .filter(({ jobKind }) => jobKind === "consistency")
    .map((job) => ({ ...job, targetId: null }));
  const check = useJob(checks, "consistency");
  const state = consistencyStateOf({ idea, questions, glossary }, jobs);
  const open = conflicts.filter(({ status }) => status === "open");

  return (
    <div className="grid min-w-0 gap-3">
      <JobStatus jobs={checks} kind="consistency" />
      {open.length === 0 && !check.isVisible && (
        <EmptyState icon={ShieldCheckIcon} title={NO_CONFLICT_TITLES[state]} />
      )}
      {open.map((conflict) => (
        <Alert key={conflict.id} className="bg-warning text-warning-foreground">
          <TriangleAlertIcon />
          <AlertTitle>Teiginiai prieštarauja vienas kitam</AlertTitle>
          <AlertDescription className="grid gap-3 text-warning-foreground">
            {(["A", "B"] as const).map((side) => (
              <div key={side} className="grid gap-1">
                <p className="font-medium break-words">{conflict[`statement${side}`]}</p>
                <p className="text-xs">{nameSource(conflict[`source${side}`])}</p>
                <Button
                  variant="outline"
                  className="justify-self-start text-foreground"
                  onClick={() => chooseWinner(db, { conflict, questions, winner: side })}
                >
                  <CheckIcon />
                  Teisingas šis
                </Button>
              </div>
            ))}
            <div className="flex flex-wrap gap-2">
              <Button variant="ghost" onClick={() => turnIntoQuestion(db, conflict)}>
                <CircleHelpIcon />
                Kurti klausimą
              </Button>
              <Button
                variant="ghost"
                onClick={() => {
                  setConflictStatus(db, conflict.id, "dismissed");
                  notifyWithUndo("Prieštaravimas atmestas", () =>
                    setConflictStatus(db, conflict.id, "open"),
                  );
                }}
              >
                <XIcon />
                Tai ne prieštaravimas
              </Button>
            </div>
          </AlertDescription>
        </Alert>
      ))}
      <Button
        variant="outline"
        className="justify-self-start"
        disabled={check.isActive}
        onClick={() => requestJob({ kind: "consistency", ideaId: idea.id, targetId: null })}
      >
        <ShieldCheckIcon />
        Tikrinti prieštaravimus
      </Button>
    </div>
  );
};
