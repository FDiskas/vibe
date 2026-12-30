import {
  ArrowRightIcon,
  CheckCheckIcon,
  CheckIcon,
  RotateCcwIcon,
  SkipForwardIcon,
} from "lucide-react";
import { ActionButton } from "@/components/action-button";
import { Disclosure } from "@/components/disclosure";
import { Button } from "@/components/ui/button";
import { useEvolu } from "@/db/evolu";
import type { AnalysisReport } from "@/db/rows";
import { nowIso, toFlag } from "@/db/values";
import { FindingCards } from "@/features/analysis/finding-cards";
import { JobStatus, useJob } from "@/features/jobs/job-status";
import { JOB_BUSY } from "@/features/jobs/job-view";
import { ProposalPanel } from "@/features/proposals/proposal-panel";
import { pendingProposal } from "@/features/proposals/proposal-store";
import { SuggestedQuestions } from "@/features/questions/suggested-questions";
import { Generate } from "@/features/routing/generate";
import { sortByArea } from "@/features/technology/item-state";
import { TechnologyChoice } from "@/features/technology/technology-choice";
import { OWN_CHOICE, selectionOf } from "@/features/technology/technology-pick";
import { acceptItems, rejectItems, restoreItems } from "@/features/technology/technology-store";
import { usePicks } from "@/features/technology/use-picks";
import { StepFrame } from "../step-frame";
import { useWizard } from "../use-wizard";

const CheckAgain = () => {
  const db = useEvolu();
  const { rows, facts } = useWizard();
  const { idea, jobs, technologyItems } = rows;
  const rejected = technologyItems.filter(({ status }) => status === "rejected");
  const analysis = useJob(jobs, "analysis");
  const technology = useJob(jobs, "technology");
  const busy = analysis.isActive || technology.isActive ? JOB_BUSY : null;
  const again = (
    <Generate kind="analysis" ideaId={idea.id} label="Patikrinti iš naujo" disabledReason={busy} />
  );
  return (
    <>
      {facts.isAnalysisOutdated && (
        <div className="grid justify-items-start gap-2 rounded-lg bg-warning p-3 text-sm text-warning-foreground">
          <p>Po šios patikros sprendimai pasikeitė.</p>
          <div className="text-foreground">{again}</div>
        </div>
      )}
      <Disclosure title="Daugiau galimybių">
        <div className="flex flex-wrap items-start gap-2 pt-1">
          {!facts.isAnalysisOutdated && again}
          <Generate
            kind="technology"
            ideaId={idea.id}
            label="Siūlyti kitas technologijas"
            disabledReason={busy}
          />
          {rejected.length > 0 && (
            <Button variant="outline" onClick={() => restoreItems(db, rejected)}>
              <RotateCcwIcon />
              Grąžinti atmestas technologijas ({rejected.length})
            </Button>
          )}
        </div>
      </Disclosure>
    </>
  );
};

/** Findings to read and technologies to choose. The step ends only when the user has seen both. */
export const AnalysisReview = ({ report }: { readonly report: AnalysisReport }) => {
  const db = useEvolu();
  const { rows, facts, isReview, goOn, goToNext } = useWizard();
  const { idea, jobs, questions, proposals, technologyItems } = rows;
  const [pickOf, setPick, clearPicks] = usePicks(idea.id);
  const pending = sortByArea(technologyItems.filter(({ status }) => status === "pending"));
  const suggested = questions.filter(({ status }) => status === "suggested");
  const correction = pendingProposal(proposals, "export");
  const isUnwritten = pending.some(({ id }) => {
    const pick = pickOf(id);
    return pick.id === OWN_CHOICE && pick.text.trim() === "";
  });

  const finish = (): void => {
    const selections = pending.map((item) => ({
      item,
      selection: selectionOf(item, pickOf(item.id)),
    }));
    rejectItems(
      db,
      selections.filter(({ selection }) => selection === null).map(({ item }) => item),
    );
    acceptItems(
      db,
      selections.flatMap(({ selection }) => (selection ? [selection] : [])),
      questions,
    );
    db.update("analysisReport", { id: report.id, reviewedAt: report.reviewedAt ?? nowIso() });
    clearPicks();
    if (isReview) goOn();
  };

  const isDone = facts.analysis === "reviewed" || facts.analysis === "skipped";
  const reason =
    suggested.length > 0
      ? "Pirma atsakykite į siūlomus klausimus"
      : isUnwritten
        ? "Įrašykite savo pasirinkimą"
        : null;
  const primary =
    isDone && pending.length === 0 ? (
      <Button onClick={goOn}>
        Toliau
        <ArrowRightIcon />
      </Button>
    ) : (
      <ActionButton disabledReason={reason} onClick={finish}>
        {pending.length > 0 ? <CheckCheckIcon /> : <CheckIcon />}
        {pending.length > 0 ? `Priimti visas (${pending.length})` : "Peržiūrėjau"}
      </ActionButton>
    );
  return (
    <StepFrame
      title={pending.length > 0 ? "Peržiūrėkite išvadas ir technologijas" : "Analizės išvados"}
      kicker={
        pending.length > 0
          ? "Kiekvienai daliai pažymėta rekomendacija. Į aprašymą pateks tai, ką pasirinksite."
          : null
      }
      primary={primary}
      secondary={
        !isDone && (
          <Button
            variant="ghost"
            onClick={() => db.update("idea", { id: idea.id, isAnalysisSkipped: toFlag(true) })}
          >
            <SkipForwardIcon />
            Praleisti
          </Button>
        )
      }
    >
      <JobStatus jobs={jobs} kind="analysis" />
      <JobStatus jobs={jobs} kind="technology" />
      <FindingCards report={report} />
      {correction && (
        <Disclosure title="Amber siūlo pataisytą eksporto tekstą">
          <ProposalPanel
            key={correction.id}
            idea={idea}
            proposal={correction}
            title="Siūlomas pataisytas eksporto tekstas"
            original={idea.descriptionMarkdown}
          />
        </Disclosure>
      )}
      {suggested.length > 0 && (
        <section aria-label="Siūlomi klausimai" className="grid min-w-0 gap-2">
          <h4 className="text-base font-semibold">Kliūtims išspręsti siūlomi klausimai</h4>
          <SuggestedQuestions idea={idea} questions={suggested} onAccepted={goToNext} />
        </section>
      )}
      {pending.map((item) => (
        <TechnologyChoice
          key={item.id}
          item={item}
          pick={pickOf(item.id)}
          onPick={(pick) => setPick(item.id, pick)}
        />
      ))}
      <CheckAgain />
    </StepFrame>
  );
};
