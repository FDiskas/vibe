import { zipSync } from "fflate";
import { DownloadIcon, RefreshCwIcon, TriangleAlertIcon } from "lucide-react";
import { useState } from "react";
import { ActionButton } from "@/components/action-button";
import { CopyButton } from "@/components/copy-button";
import { MarkdownView } from "@/components/markdown/markdown-view";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  FULL_ON_PHONE,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { OpenedDialogProps } from "@/lib/use-opened-dialog";
import { cn } from "cn";
import { Label } from "@/components/ui/label";
import { useEvolu, type Db } from "@/db/evolu";
import type {
  AnalysisReport,
  Attachment,
  Conflict,
  GlossaryTerm,
  Idea,
  JobLog,
  Proposal,
  Question,
} from "@/db/rows";
import { Generate } from "@/features/routing/generate";
import { isIdeaImage, loadAttachmentBlob } from "@/features/attachments/attachment-store";
import { consistencyStateOf } from "@/features/consistency/consistency-freshness";
import { openConflicts } from "@/features/consistency/open-conflicts";
import { JobStatus, useJob } from "@/features/jobs/job-status";
import { JOB_BUSY } from "@/features/jobs/job-view";
import { isPreciseConfirmed } from "@/features/proposals/proposal-store";
import { productQuestions } from "@/features/questions/meta-question";
import { isTechnologyChosen } from "@/features/technology/technology-decisions";
import { useAiSetup } from "@/features/settings/setting-store";
import { downloadBlob } from "@/lib/download";
import { toFileName } from "@/lib/text";
import { notifyError, notifyInfo } from "@/lib/notify";
import {
  appendWarnings,
  buildExport,
  describeWarning,
  findExportWarnings,
  uniqueFileNames,
} from "./build-export";
import { discardAcceptedPrompt } from "./regeneration-job";

const zipExport = async (
  db: Db,
  markdown: string,
  images: ReadonlyArray<Attachment>,
): Promise<Blob> => {
  const names = uniqueFileNames(images.map(({ fileName }) => fileName));
  const files: Record<string, Uint8Array> = {
    "aprasymas.md": new TextEncoder().encode(markdown),
  };
  for (const [index, image] of images.entries()) {
    const blob = await loadAttachmentBlob(db, image);
    if (!blob) throw new Error(`„${image.fileName}“ dar atsiunčiamas iš kito įrenginio.`);
    files[`vaizdai/${names[index]}`] = new Uint8Array(await blob.arrayBuffer());
  }
  // The async version starts a worker from a blob address, which the security policy blocks.
  return new Blob([new Uint8Array(zipSync(files))], {
    type: "application/zip",
  });
};

export interface ExportDialogProps {
  readonly idea: Idea;
  readonly questions: ReadonlyArray<Question>;
  readonly glossary: ReadonlyArray<GlossaryTerm>;
  readonly conflicts: ReadonlyArray<Conflict>;
  readonly attachments: ReadonlyArray<Attachment>;
  readonly proposals: ReadonlyArray<Proposal>;
  readonly jobs: ReadonlyArray<JobLog>;
  readonly reports: ReadonlyArray<AnalysisReport>;
}

const ExportContent = (props: ExportDialogProps) => {
  const { idea, questions, glossary, conflicts, attachments, proposals, jobs, reports } = props;
  const db = useEvolu();

  const setup = useAiSetup();
  const [includesWarnings, setIncludesWarnings] = useState(false);
  const [includesImages, setIncludesImages] = useState(false);
  const regeneration = useJob(jobs, "export-regeneration");
  const images = attachments.filter(isIdeaImage);
  const clean = buildExport({ idea, questions, glossary, images });
  const consistency = consistencyStateOf({ idea, questions, glossary }, jobs);
  const check = useJob(jobs, "consistency");
  const warnings = findExportWarnings({
    idea,
    markdown: clean,
    conflicts: openConflicts(conflicts, questions),
    openQuestions: productQuestions(questions).filter(({ status }) => status === "open").length,
    isPreciseConfirmed: isPreciseConfirmed(proposals, questions),
    isTechnologyChosen: isTechnologyChosen({ idea, questions, reports }),
    consistency,
  });
  const markdown = includesWarnings ? appendWarnings(clean, warnings) : clean;

  const download = async (): Promise<void> => {
    if (!includesImages) {
      downloadBlob(new Blob([markdown], { type: "text/markdown" }), toFileName(idea.title, "md"));
      return;
    }
    try {
      downloadBlob(await zipExport(db, markdown, images), toFileName(idea.title, "zip"));
    } catch (error) {
      notifyError("Nepavyko supakuoti vaizdų", {
        description: error instanceof Error ? error.message : String(error),
      });
    }
  };

  const regenerate = (): void => {
    discardAcceptedPrompt(db, idea.id);
    notifyInfo("Eksportas atnaujintas", {
      description: "Prieštaravimai nepatikrinti, nes DI dar nenustatytas.",
    });
  };

  return (
    <>
      <JobStatus jobs={jobs} kind="export-regeneration" />
      <JobStatus jobs={jobs} kind="consistency" />
      {warnings.length > 0 && (
        <Alert className="bg-warning text-warning-foreground">
          <TriangleAlertIcon />
          <AlertTitle>Dar neapsispręsta ({warnings.length})</AlertTitle>
          <AlertDescription className="text-warning-foreground">
            <p>Eksportuoti galite ir dabar. Jūs sprendžiate, kada aprašymo užtenka.</p>
            <ul className="list-disc pl-4">
              {warnings.map(describeWarning).map((text) => (
                <li key={text} className="break-words">
                  {text}
                </li>
              ))}
            </ul>
            <Label className="min-h-11 cursor-pointer">
              <Checkbox
                className="border-current"
                checked={includesWarnings}
                onCheckedChange={(checked) => setIncludesWarnings(checked === true)}
              />
              Įtraukti įspėjimus į failą
            </Label>
            {consistency !== "fresh" && (
              <Generate
                kind="consistency"
                ideaId={idea.id}
                label="Tikrinti prieštaravimus"
                disabledReason={check.isActive ? JOB_BUSY : null}
              />
            )}
          </AlertDescription>
        </Alert>
      )}
      <div
        className="max-h-[45vh] min-w-0 overflow-y-auto rounded-md border p-4"
        data-testid="export-preview"
      >
        <MarkdownView markdown={markdown} />
      </div>
      {images.length > 0 && (
        <Label className="min-h-11 cursor-pointer">
          <Checkbox
            checked={includesImages}
            onCheckedChange={(checked) => setIncludesImages(checked === true)}
          />
          Atsisiųsti kartu su vaizdais ({images.length}) kaip .zip
        </Label>
      )}
      <DialogFooter className="flex-wrap sm:items-center">
        {setup ? (
          <Generate
            kind="export-regeneration"
            ideaId={idea.id}
            label="Sugeneruoti iš naujo"
            disabledReason={regeneration.isActive ? JOB_BUSY : null}
          />
        ) : (
          <ActionButton
            variant="ghost"
            className="sm:mr-auto"
            disabledReason={regeneration.isActive ? JOB_BUSY : null}
            onClick={regenerate}
          >
            <RefreshCwIcon />
            Sugeneruoti iš naujo
          </ActionButton>
        )}
        <Button variant="outline" onClick={download}>
          <DownloadIcon />
          Atsisiųsti {includesImages ? ".zip" : ".md"}
        </Button>
        <CopyButton text={markdown} label="Kopijuoti" />
      </DialogFooter>
    </>
  );
};

export const ExportDialog = ({
  isOpen,
  onOpenChange,
  onCloseAutoFocus,
  ...props
}: ExportDialogProps & OpenedDialogProps) => (
  <Dialog open={isOpen} onOpenChange={onOpenChange}>
    <DialogContent
      className={cn(FULL_ON_PHONE, "sm:max-w-3xl")}
      onCloseAutoFocus={onCloseAutoFocus}
    >
      <DialogHeader>
        <DialogTitle>Eksportas</DialogTitle>
        <DialogDescription>
          Savarankiškas aprašymas, kurį galite duoti DI agentui.
        </DialogDescription>
      </DialogHeader>
      <ExportContent {...props} />
    </DialogContent>
  </Dialog>
);
