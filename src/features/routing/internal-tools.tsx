import type { Idea, JobLog, Attachment, Question } from "@/db/rows";
import { JOB_KIND_LABELS } from "@/features/jobs/job-view";
import { JobStatus, useJob } from "@/features/jobs/job-status";
import { INTERNAL_KINDS } from "@/shared/statuses";
import { Generate } from "./generate";

interface Props {
  idea: Idea;
  jobs: readonly JobLog[];
  attachments: readonly Attachment[];
  questions: readonly Question[];
}
function Tool({
  kind,
  idea,
  jobs,
  attachments,
  questions,
}: Props & { kind: (typeof INTERNAL_KINDS)[number] }) {
  const job = useJob(jobs, kind);
  const disabled =
    job.isActive ||
    (kind === "image-description" && !attachments.some((a) => a.ownerKind === "description")) ||
    (kind === "embeddings" && !questions.some((q) => q.status === "resolved"));
  return (
    <div className="grid min-w-0 gap-1 py-2">
      <Generate
        kind={kind}
        ideaId={idea.id}
        label={"Generuoti · " + JOB_KIND_LABELS[kind].name}
        disabled={disabled}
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
