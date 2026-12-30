import { ArrowRightIcon, SkipForwardIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useEvolu } from "@/db/evolu";
import { toFlag } from "@/db/values";
import { JobStatus, useJob } from "@/features/jobs/job-status";
import { OwnQuestionButton } from "@/features/questions/manual-question-dialog";
import { Generate } from "@/features/routing/generate";
import { notifyWithUndo } from "@/lib/notify";
import { StepFrame } from "../step-frame";
import { useWizard } from "../use-wizard";

export const AnalysisStart = () => {
  const db = useEvolu();
  const { rows, isReview, goOn } = useWizard();
  const { idea, jobs } = rows;
  const { isActive } = useJob(jobs, "analysis");
  const setSkipped = (isSkipped: boolean): void => {
    db.update("idea", { id: idea.id, isAnalysisSkipped: toFlag(isSkipped) });
  };
  const skip = (): void => {
    setSkipped(true);
    notifyWithUndo("Analizė praleista", () => setSkipped(false));
  };
  const check = (
    <Generate
      kind="analysis"
      ideaId={idea.id}
      label="Patikrinti įgyvendinamumą"
      primary
      disabledReason={null}
    />
  );
  return (
    <StepFrame
      title={isActive ? "Amber tikrina įgyvendinamumą" : "Ar tai įmanoma sukurti?"}
      kicker="Amber ieškos kliūčių, kainų ir ribų, tada pasiūlys technologijas."
      primary={!isActive && check}
      secondary={
        isReview ? (
          <Button variant="ghost" onClick={goOn}>
            Toliau
            <ArrowRightIcon />
          </Button>
        ) : (
          <Button variant="ghost" onClick={skip}>
            <SkipForwardIcon />
            Praleisti
          </Button>
        )
      }
    >
      <JobStatus jobs={jobs} kind="analysis" />
      <p className="text-sm text-pretty text-muted-foreground">
        Patikra trunka kelias minutes. Galite uždaryti idėją ir grįžti vėliau.
      </p>
      {!isActive && (
        <div>
          <OwnQuestionButton ideaId={idea.id} />
        </div>
      )}
    </StepFrame>
  );
};
