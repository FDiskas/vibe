import { ArrowRightIcon, DownloadIcon } from "lucide-react";
import { useState } from "react";
import { CopyButton } from "@/components/copy-button";
import { MarkdownView } from "@/components/markdown/markdown-view";
import { Button } from "@/components/ui/button";
import { useEvolu } from "@/db/evolu";
import { isIdeaImage } from "@/features/attachments/attachment-store";
import { consistencyStateOf } from "@/features/consistency/consistency-freshness";
import {
  appendWarnings,
  findExportWarnings,
  type ExportWarning,
} from "@/features/export/build-export";
import {
  buildContent,
  CONTENT_TEXTS,
  downloadExport,
  FORMAT_TEXTS,
  markExported,
  withoutMarkdown,
} from "@/features/export/export-content";
import { isPreciseConfirmed } from "@/features/proposals/description-state";
import { isTechnologyChosen } from "@/features/technology/technology-decisions";
import { notifyError } from "@/lib/notify";
import { StepFrame } from "../step-frame";
import { useWizard } from "../use-wizard";
import { DEFAULT_VARIANT, ExportVariants } from "./export-variants";
import { ExportWarnings } from "./export-warnings";

const useExportWarnings = (markdown: string): ExportWarning[] => {
  const { rows, facts } = useWizard();
  const { idea, questions, proposals, reports, jobs } = rows;
  return findExportWarnings({
    idea,
    markdown,
    conflicts: facts.conflicts,
    openQuestions: facts.waiting.length + facts.postponed.length,
    isPreciseConfirmed: isPreciseConfirmed(proposals, questions),
    isTechnologyChosen: isTechnologyChosen({ idea, questions, reports }),
    consistency: consistencyStateOf(questions, jobs),
    analysisDoubt:
      facts.analysis === "unreviewed" ? "unreviewed" : facts.isAnalysisOutdated ? "outdated" : null,
  });
};

/** One recommended file with its preview. A warning never blocks it, but offers the way to fix it. */
export const ExportStep = () => {
  const db = useEvolu();
  const { rows, isReview, goOn, stay } = useWizard();
  const { idea, questions, glossary, attachments } = rows;
  const [variant, setVariant] = useState(DEFAULT_VARIANT);
  const images = attachments.filter(isIdeaImage);
  const clean = buildContent(variant.content, { idea, questions, glossary, images });
  const warnings = useExportWarnings(clean);
  const markdown = variant.includesWarnings ? appendWarnings(clean, warnings) : clean;
  const text = variant.format === "txt" ? withoutMarkdown(markdown) : markdown;
  const isDone = idea.exportedAt !== null && isReview;

  /** The step stays open, so that the user can also take the other form of the file. */
  const finish = (): void => {
    stay();
    markExported(db, idea.id);
  };
  const download = async (): Promise<void> => {
    try {
      await downloadExport(db, { title: idea.title, text, format: variant.format, images });
      finish();
    } catch (error) {
      notifyError("Nepavyko paruošti failo", {
        description: error instanceof Error ? error.message : String(error),
      });
    }
  };

  const copy = (
    <CopyButton
      text={text}
      label="Kopijuoti"
      variant={isDone ? "outline" : "default"}
      onCopied={finish}
    />
  );
  return (
    <StepFrame
      title={`${CONTENT_TEXTS[variant.content].label}, ${FORMAT_TEXTS[variant.format].label}`}
      kicker="Nukopijuokite ir duokite DI agentui arba programuotojui."
      primary={
        isDone ? (
          <Button onClick={goOn}>
            Toliau
            <ArrowRightIcon />
          </Button>
        ) : (
          copy
        )
      }
      secondary={
        <>
          <Button variant="outline" onClick={download}>
            <DownloadIcon />
            Atsisiųsti
          </Button>
          {isDone && copy}
        </>
      }
    >
      <ExportWarnings warnings={warnings} />
      <div
        role="region"
        aria-label="Peržiūra"
        // The keyboard can scroll the text only when the box takes the focus.
        // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex
        tabIndex={0}
        className="max-h-[45dvh] min-w-0 overflow-y-auto rounded-lg border p-4 outline-none focus-visible:ring-[3px] focus-visible:ring-ring"
        data-testid="export-preview"
      >
        {variant.format === "txt" ? (
          <p className="text-sm whitespace-pre-wrap [overflow-wrap:anywhere]">{text}</p>
        ) : (
          <MarkdownView markdown={text} />
        )}
      </div>
      <ExportVariants
        variant={variant}
        onChange={setVariant}
        hasImages={images.length > 0}
        hasWarnings={warnings.length > 0}
      />
    </StepFrame>
  );
};
