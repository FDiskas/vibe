import { costOfJobs, formatShortCost } from "@/features/costs/ledger";
import type { Attachment, Conflict, JobLog, Question, VerificationItem } from "@/db/rows";
import type { IdeaId } from "@/db/schema";
import { openConflicts as openConflictsOf } from "@/features/consistency/open-conflicts";
import { countStoppedAutomaticJobs, isJobUnfinished } from "@/features/jobs/job-view";

export interface CardSummary {
  readonly cost: string;
  /** False while nothing was paid, so the card needs no price. */
  readonly hasCost: boolean;
  readonly hasUnknownCost: boolean;
  readonly openQuestions: number;
  readonly openConflicts: number;
  readonly waitingItems: number;
  readonly thumbnail: Attachment | null;
  /** AI work on the idea itself or on any of its questions. */
  readonly unfinishedJobs: ReadonlyArray<JobLog>;
  /** Automatic jobs that stopped and wait for a decision of the user. */
  readonly stoppedJobs: number;
}

export interface BoardRows {
  readonly questions: ReadonlyArray<Question>;
  readonly conflicts: ReadonlyArray<Conflict>;
  readonly items: ReadonlyArray<VerificationItem>;
  readonly attachments: ReadonlyArray<Attachment>;
  readonly jobs: ReadonlyArray<JobLog>;
  readonly eurPerUsd: number;
}

const countByIdea = (rows: ReadonlyArray<{ readonly ideaId: string }>): Map<string, number> => {
  const counts = new Map<string, number>();
  for (const { ideaId } of rows) counts.set(ideaId, (counts.get(ideaId) ?? 0) + 1);
  return counts;
};

/** Returns a lookup of what each card shows besides its own text. */
export const summarizeCards = ({
  questions,
  conflicts,
  items,
  attachments,
  jobs,
  eurPerUsd,
}: BoardRows): ((ideaId: string) => CardSummary) => {
  const openQuestions = countByIdea(questions.filter(({ status }) => status === "open"));
  const openConflicts = countByIdea(openConflictsOf(conflicts, questions));
  const waitingItems = countByIdea(items.filter(({ status }) => status === "waiting"));
  const all = Map.groupBy(jobs, (j) => j.ideaId);
  const unfinishedJobs = Map.groupBy(jobs.filter(isJobUnfinished), ({ ideaId }) => ideaId);
  return (ideaId) => {
    const image = attachments.find(
      (attachment) => attachment.ideaId === ideaId && attachment.ownerKind === "description",
    );
    const cost = costOfJobs(all.get(ideaId as IdeaId) ?? [], eurPerUsd);
    return {
      cost: formatShortCost(cost),
      hasCost: cost.known > 0 || cost.unknown > 0,
      hasUnknownCost: cost.unknown > 0,
      openQuestions: openQuestions.get(ideaId) ?? 0,
      openConflicts: openConflicts.get(ideaId) ?? 0,
      waitingItems: waitingItems.get(ideaId) ?? 0,
      thumbnail: attachments.find(({ id }) => id === image?.thumbnailAttachmentId) ?? image ?? null,
      unfinishedJobs: unfinishedJobs.get(ideaId as IdeaId) ?? [],
      stoppedJobs: countStoppedAutomaticJobs(all.get(ideaId as IdeaId) ?? []),
    };
  };
};
