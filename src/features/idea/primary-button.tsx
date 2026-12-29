import {
  ArchiveRestoreIcon,
  FileOutputIcon,
  ListChecksIcon,
  MessageCircleIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import type { JobLog } from "@/db/rows";
import type { IdeaId } from "@/db/schema";
import { useJob } from "@/features/jobs/job-status";
import { JOB_BUSY } from "@/features/jobs/job-view";
import { Generate } from "@/features/routing/generate";
import type { JobKind } from "@/shared/statuses";
import type { PrimaryAction } from "./primary-action";

const GENERATED = {
  discuss: { kind: "idea-discussion", label: "Aptarti idėją" },
  ask: { kind: "question-generation", label: "Kitas klausimas" },
  prepare: { kind: "precise-description", label: "Paruošti tikslų aprašymą" },
} as const satisfies Partial<Record<PrimaryAction, { kind: JobKind; label: string }>>;

const DIRECT = {
  restore: { icon: ArchiveRestoreIcon, label: "Grąžinti iš archyvo" },
  answer: { icon: MessageCircleIcon, label: "Atsakyti" },
  export: { icon: FileOutputIcon, label: "Eksportuoti" },
  verify: { icon: ListChecksIcon, label: "Patikrinti įgyvendinimą" },
} as const;

interface PrimaryButtonProps {
  readonly action: PrimaryAction;
  readonly ideaId: IdeaId;
  readonly jobs: ReadonlyArray<JobLog>;
  readonly onPrepare: () => void;
  /** What the buttons do that start no AI work. */
  readonly onDirect: Readonly<Record<keyof typeof DIRECT, () => void>>;
}

const isDirect = (action: PrimaryAction): action is keyof typeof DIRECT => action in DIRECT;

export const PrimaryButton = ({
  action,
  ideaId,
  jobs,
  onPrepare,
  onDirect,
}: PrimaryButtonProps) => {
  const generated = isDirect(action) ? null : GENERATED[action];
  const { isActive } = useJob(jobs, generated?.kind ?? "idea-discussion");
  if (isDirect(action)) {
    const { icon: Icon, label } = DIRECT[action];
    return (
      <Button data-primary-action={action} onClick={onDirect[action]}>
        <Icon />
        {label}
      </Button>
    );
  }
  return (
    <div data-primary-action={action} className="min-w-0">
      <Generate
        key={action}
        {...GENERATED[action]}
        ideaId={ideaId}
        primary
        disabledReason={isActive ? JOB_BUSY : null}
        {...(action === "prepare" && { onStarted: onPrepare })}
      />
    </div>
  );
};
