import { hasImplementationMark } from "@/db/idea-status";
import type {
  AnalysisReport,
  Attachment,
  Conflict,
  Idea,
  JobLog,
  Proposal,
  Question,
  TechnologyItem,
  VerificationItem,
} from "@/db/rows";
import { costOfJobs } from "@/features/costs/ledger";
import { describeSpent } from "@/features/costs/rounded-price";
import { factsOf, type IdeaRows } from "@/features/wizard/idea-facts";
import { nextStepText, type NextStepText } from "@/features/wizard/next-label";
import { stageMarks, type StageMark } from "@/features/wizard/progress";
import { nextStepOf, STAGE_LABELS } from "@/features/wizard/wizard-step";

export interface CardSummary {
  readonly next: NextStepText;
  /** Where the idea stands, in words and as marks. */
  readonly stage: string;
  readonly marks: ReadonlyArray<StageMark>;
  readonly isImplementing: boolean;
  /** The known cost, rounded, or null while nothing was paid. */
  readonly cost: string | null;
  readonly thumbnail: Attachment | null;
}

export interface BoardRows {
  readonly ideas: ReadonlyArray<Idea>;
  readonly questions: ReadonlyArray<Question>;
  readonly conflicts: ReadonlyArray<Conflict>;
  readonly items: ReadonlyArray<VerificationItem>;
  readonly proposals: ReadonlyArray<Proposal>;
  readonly reports: ReadonlyArray<AnalysisReport>;
  readonly technologyItems: ReadonlyArray<TechnologyItem>;
  readonly attachments: ReadonlyArray<Attachment>;
  readonly jobs: ReadonlyArray<JobLog>;
  readonly eurPerUsd: number;
  readonly now: number;
}

type IdeaRow = { readonly ideaId: string | null };

const lookUp = <Row extends IdeaRow>(
  rows: ReadonlyArray<Row>,
): ((ideaId: string) => ReadonlyArray<Row>) => {
  const byIdea = Map.groupBy(rows, ({ ideaId }) => ideaId);
  return (ideaId) => byIdea.get(ideaId) ?? [];
};

const ANSWERS = "Atsakyta klausimų";

/** What each card shows besides its own text. */
export const summarizeCards = ({
  ideas,
  eurPerUsd,
  now,
  ...rows
}: BoardRows): ReadonlyMap<string, CardSummary> => {
  const of = {
    questions: lookUp(rows.questions),
    conflicts: lookUp(rows.conflicts),
    items: lookUp(rows.items),
    proposals: lookUp(rows.proposals),
    reports: lookUp(rows.reports),
    technologyItems: lookUp(rows.technologyItems),
    attachments: lookUp(rows.attachments),
    jobs: lookUp(rows.jobs),
  };
  const summarize = (idea: Idea): CardSummary => {
    const { id } = idea;
    const own: IdeaRows = {
      idea,
      questions: of.questions(id),
      conflicts: of.conflicts(id),
      jobs: of.jobs(id),
      proposals: of.proposals(id),
      reports: of.reports(id),
      technologyItems: of.technologyItems(id),
      items: of.items(id),
    };
    const facts = factsOf(own, now);
    const step = nextStepOf(idea, facts);
    const attachments = of.attachments(id);
    const image = attachments.find(({ ownerKind }) => ownerKind === "description");
    const cost = costOfJobs(own.jobs, eurPerUsd).known;
    const answered = facts.answered.length;
    return {
      next: nextStepText(own, step, facts),
      stage:
        step.stage === "questions" && answered > 0
          ? `${ANSWERS}: ${answered}`
          : STAGE_LABELS[step.stage],
      marks: stageMarks(step, facts.conflicts.length > 0),
      isImplementing: hasImplementationMark(idea),
      cost: cost > 0 ? describeSpent(cost) : null,
      thumbnail:
        rows.attachments.find((each) => each.id === image?.thumbnailAttachmentId) ?? image ?? null,
    };
  };
  return new Map(ideas.map((idea) => [idea.id, summarize(idea)]));
};
