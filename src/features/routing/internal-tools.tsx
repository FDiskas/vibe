import type { Idea, JobLog, Attachment, Question } from "@/db/rows";
import { triggerOf } from "@/features/automation/triggers";
import { useSettings } from "@/features/settings/setting-store";
import { JOB_BUSY, JOB_KIND_LABELS } from "@/features/jobs/job-view";
import { JobStatus, useJob } from "@/features/jobs/job-status";
import { INTERNAL_KINDS, type JobKind } from "@/shared/statuses";
import { Generate } from "./generate";

interface Props {
  idea: Idea;
  jobs: readonly JobLog[];
  attachments: readonly Attachment[];
  questions: readonly Question[];
}
const findMissingInput = (
  kind: JobKind,
  { attachments, questions }: Pick<Props, "attachments" | "questions">,
): string | null => {
  if (kind === "image-description" && !attachments.some((a) => a.ownerKind === "description"))
    return "Prie aprašymo nėra pridėto vaizdo";
  if (kind === "embeddings" && !questions.some((q) => q.status === "resolved"))
    return "Dar nėra priimtų sprendimų, kuriuos būtų galima lyginti";
  return null;
};

function Tool({
  kind,
  idea,
  jobs,
  attachments,
  questions,
}: Props & { kind: (typeof INTERNAL_KINDS)[number] }) {
  const job = useJob(jobs, kind);
  const { triggers } = useSettings();
  if (triggerOf(kind, triggers) === "off") return null;
  const missing = findMissingInput(kind, { attachments, questions });
  return (
    <div className="grid min-w-0 gap-1 py-2">
      <Generate
        kind={kind}
        ideaId={idea.id}
        label={"Generuoti · " + JOB_KIND_LABELS[kind].name}
        disabledReason={job.isActive ? JOB_BUSY : missing}
      />
      <JobStatus jobs={jobs} kind={kind} />
    </div>
  );
}
export function InternalTools(props: Props) {
  return (
    <div>
      <p className="text-xs text-muted-foreground">
        Rezultatai saugomi tik šiame įrenginyje. Jie padeda rengti klausimus ir atsakymus, į
        eksportą nepatenka.
      </p>
      <div className="divide-y">
        {INTERNAL_KINDS.map((kind) => (
          <Tool key={kind} kind={kind} {...props} />
        ))}
      </div>
    </div>
  );
}
