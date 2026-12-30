import type {
  Conflict,
  GlossaryTerm,
  Idea,
  JobLog,
  Proposal,
  Question,
  TechnologyItem,
  VerificationItem,
} from "@/db/rows";
import { summarizeCards, type BoardRows, type CardSummary } from "@/features/board/card-summary";
import type { Pricing } from "@/features/costs/charge";

/** Prices as they are before the user, the catalog or the ECB adds something. */
export const NO_PRICING: Pricing = { rates: {}, snapshots: [], eurPerUsd: 0.9 };

const CREATED_AT = "2026-01-01T10:00:00.000Z";

/** Ids are branded strings, so tests cast plain text once, here. */
export const asId = <Id>(value: string): Id => value as unknown as Id;

const base = {
  createdAt: CREATED_AT,
  updatedAt: null,
  importedCreatedAt: null,
};

export const buildIdea = (changes: Partial<Idea> = {}): Idea => ({
  ...base,
  id: asId("idea-1"),
  title: "Bėgimo treneris",
  descriptionMarkdown: "Programėlė sudaro bėgimo planą.",
  status: "ready",
  position: "a0",
  isArchived: null,
  isImplementing: null,
  implementationUrl: null,
  implementationNotes: null,
  acceptedPromptMarkdown: null,
  acceptedPromptStale: 0,
  isTitleGenerated: null,
  settledKey: null,
  isAnalysisSkipped: null,
  exportedAt: null,
  ...changes,
});

export const buildQuestion = (changes: Partial<Question> = {}): Question => ({
  ...base,
  id: asId("question-1"),
  ideaId: asId("idea-1"),
  title: "Kas naudosis programėle?",
  bodyMarkdown: "Rinkitės vieną grupę.",
  status: "resolved",
  decisionMarkdown: "Programėlė skirta pradedantiesiems.",
  decisionSource: "manual",
  suggestedDecisionMarkdown: null,
  suggestedCancelReason: null,
  needsReview: 0,
  position: "a0",
  resolvedAt: CREATED_AT,
  technologyArea: null,
  adrReason: null,
  decisionRole: null,
  optionsJson: null,
  postponedAt: null,
  isRecommendationAccepted: null,
  ...changes,
});

export const buildTerm = (changes: Partial<GlossaryTerm> = {}): GlossaryTerm => ({
  ...base,
  id: asId("term-1"),
  ideaId: asId("idea-1"),
  term: "Planas",
  definitionMarkdown: "Savaitės treniruočių sąrašas.",
  source: "ai",
  ...changes,
});

export const buildConflict = (changes: Partial<Conflict> = {}): Conflict => ({
  ...base,
  id: asId("conflict-1"),
  ideaId: asId("idea-1"),
  statementA: "Programėlė nemokama",
  statementB: "Programėlė kainuoja 5 €",
  sourceA: "question:question-2",
  sourceB: "question:question-1",
  status: "open",
  resolutionJson: null,
  isUncertain: null,
  topic: null,
  recommendedSide: null,
  recommendedReason: null,
  ...changes,
});

export const buildItem = (changes: Partial<VerificationItem> = {}): VerificationItem => ({
  ...base,
  id: asId("item-1"),
  ideaId: asId("idea-1"),
  title: "Mygtukas neveikia",
  detailMarkdown: "Paspaudus nieko nevyksta.",
  fixPromptMarkdown: "Sutvarkyk mygtuką „Pradėti“.",
  status: "waiting",
  position: "a0",
  ...changes,
});

export const buildTechnologyItem = (changes: Partial<TechnologyItem> = {}): TechnologyItem => ({
  ...base,
  id: asId("technology-1"),
  ideaId: asId("idea-1"),
  area: "stack",
  choice: "React 19",
  reason: "Didelė ekosistema, bet daugiau kodo nei su Svelte.",
  alternativesMarkdown: "- Svelte 5",
  alternativesJson: null,
  sourcesMarkdown: null,
  status: "pending",
  isEdited: 0,
  questionId: null,
  position: "a0",
  ...changes,
});

export const buildProposal = (changes: Partial<Proposal> = {}): Proposal => ({
  ...base,
  id: asId("proposal-1"),
  ideaId: asId("idea-1"),
  kind: "description",
  bodyMarkdown: "Naujas aprašymas",
  status: "pending",
  decisionsKey: null,
  ...changes,
});

export const buildJob = (changes: Partial<JobLog> = {}): JobLog =>
  ({
    ...base,
    id: asId("job-1"),
    ideaId: asId("idea-1"),
    targetId: null,
    deviceId: "device-1",
    jobKind: "consistency",
    attempt: 1,
    status: "running",
    queuedAt: CREATED_AT,
    startedAt: CREATED_AT,
    finishedAt: null,
    durationMs: null,
    contextChars: null,
    outputChars: null,
    responseMs: null,
    errorName: null,
    errorMessage: null,
    note: null,
    ...changes,
  }) as JobLog;

/** What the board shows about one idea with the given rows. */
export const cardOf = ({
  idea = buildIdea(),
  ...rows
}: Partial<Omit<BoardRows, "ideas">> & { readonly idea?: Idea }): CardSummary =>
  summarizeCards({
    ideas: [idea],
    questions: [],
    conflicts: [],
    items: [],
    proposals: [],
    reports: [],
    technologyItems: [],
    attachments: [],
    jobs: [],
    eurPerUsd: NO_PRICING.eurPerUsd,
    now: Date.parse(CREATED_AT),
    ...rows,
  }).get(idea.id)!;
