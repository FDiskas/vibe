import type {
  AnalysisReport,
  Conflict,
  Idea,
  JobLog,
  Proposal,
  Question,
  TechnologyItem,
  VerificationItem,
} from "@/db/rows";
import { hasImplementationMark } from "@/db/idea-status";
import { productSetVersion } from "@/features/consistency/decision-set";
import { openConflicts } from "@/features/consistency/open-conflicts";
import { isJobActive, latestJob, toJobView } from "@/features/jobs/job-view";
import { descriptionStateOf, type DescriptionState } from "@/features/proposals/description-state";
import { productQuestions } from "@/features/questions/meta-question";
import { countPending } from "@/features/technology/item-state";
import type { JobKind } from "@/shared/statuses";
import {
  answeredQuestions,
  postponedQuestions,
  questionSearchOf,
  waitingQuestions,
  type QuestionSearch,
} from "./question-path";

/** The rows of one idea that decide its next step. */
export interface IdeaRows {
  readonly idea: Idea;
  readonly questions: ReadonlyArray<Question>;
  readonly conflicts: ReadonlyArray<Conflict>;
  readonly jobs: ReadonlyArray<JobLog>;
  readonly proposals: ReadonlyArray<Proposal>;
  readonly reports: ReadonlyArray<AnalysisReport>;
  readonly technologyItems: ReadonlyArray<TechnologyItem>;
  readonly items: ReadonlyArray<VerificationItem>;
}

export type AnalysisState = "missing" | "unreviewed" | "reviewed" | "skipped";

export interface IdeaFacts {
  /** The version of the accepted product decisions. */
  readonly version: string;
  readonly waiting: ReadonlyArray<Question>;
  readonly postponed: ReadonlyArray<Question>;
  readonly answered: ReadonlyArray<Question>;
  readonly search: QuestionSearch;
  readonly conflicts: ReadonlyArray<Conflict>;
  readonly description: DescriptionState;
  readonly analysis: AnalysisState;
  /** The analysis is older than a product decision. */
  readonly isAnalysisOutdated: boolean;
  readonly isExported: boolean;
  readonly isImplementing: boolean;
  /** The AI jobs of the idea itself that run or wait now. */
  readonly activeKinds: ReadonlySet<JobKind>;
}

export const lastDecisionTime = (questions: ReadonlyArray<Question>): string =>
  productQuestions(questions)
    .filter(({ status, technologyArea }) => status === "resolved" && !technologyArea)
    .map(({ resolvedAt }) => resolvedAt ?? "")
    .toSorted()
    .at(-1) ?? "";

const analysisStateOf = ({
  idea,
  questions,
  reports,
  technologyItems,
}: IdeaRows): AnalysisState => {
  const report = reports.at(-1);
  const isWaiting =
    countPending(technologyItems) > 0 || questions.some(({ status }) => status === "suggested");
  if (report?.reviewedAt && !isWaiting) return "reviewed";
  if (idea.isAnalysisSkipped) return "skipped";
  return report ? "unreviewed" : "missing";
};

/** A product that is already being built needs no first description. An old one still needs its update. */
export const needsDescription = ({
  description,
  isImplementing,
}: Pick<IdeaFacts, "description" | "isImplementing">): boolean =>
  description !== "confirmed" && !(isImplementing && description === "unprepared");

/** Nobody asks if a product can be built while it is being built. */
export const needsAnalysis = ({
  analysis,
  isImplementing,
}: Pick<IdeaFacts, "analysis" | "isImplementing">): boolean =>
  analysis === "missing" && !isImplementing;

const ACTIVE_CANDIDATES: ReadonlyArray<JobKind> = [
  "question-generation",
  "question-batch",
  "consistency",
  "precise-description",
  "analysis",
  "technology",
  "idea-discussion",
];

export const factsOf = (rows: IdeaRows, now: number): IdeaFacts => {
  const { idea, questions, conflicts, jobs, reports, items } = rows;
  const report = reports.at(-1);
  const isImplementing = hasImplementationMark(idea);
  return {
    version: productSetVersion(questions),
    waiting: waitingQuestions(questions),
    postponed: postponedQuestions(questions),
    answered: answeredQuestions(questions),
    search: questionSearchOf(rows, now),
    conflicts: openConflicts(conflicts, questions),
    description: descriptionStateOf(rows),
    analysis: analysisStateOf(rows),
    isAnalysisOutdated: Boolean(report && lastDecisionTime(questions) > report.createdAt),
    // An idea of an earlier version did not keep the time of its export.
    isExported: idea.exportedAt !== null || isImplementing || items.length > 0,
    isImplementing,
    activeKinds: new Set(
      ACTIVE_CANDIDATES.filter((kind) => {
        const job = latestJob(jobs, kind, null);
        return job !== null && isJobActive(toJobView(job, now));
      }),
    ),
  };
};
