/** The columns of the board, in order. */
export const IDEA_STATUSES = ["idea", "questions", "ready", "done"] as const;
export type IdeaStatus = (typeof IDEA_STATUSES)[number];

/** Earlier versions stored these. Synced devices and old backups can still bring them. */
export const LEGACY_IDEA_STATUSES = ["analyzing", "implementing", "cancelled"] as const;
export type LegacyIdeaStatus = (typeof LEGACY_IDEA_STATUSES)[number];

export const STORED_IDEA_STATUSES = [...IDEA_STATUSES, ...LEGACY_IDEA_STATUSES] as const;
export type StoredIdeaStatus = (typeof STORED_IDEA_STATUSES)[number];

export const IDEA_STATUS_LABELS: Record<IdeaStatus, string> = {
  idea: "Idėja",
  questions: "Klausimai",
  ready: "Paruošta",
  done: "Baigta",
};

export const isIdeaStatus = (value: unknown): value is IdeaStatus =>
  IDEA_STATUSES.some((status) => status === value);

/** "suggested" waits for the user to accept it, and until then it is no part of the idea. */
export const QUESTION_STATUSES = ["open", "resolved", "cancelled", "suggested"] as const;
export type QuestionStatus = (typeof QUESTION_STATUSES)[number];

export const DECISION_SOURCES = ["ai-suggested", "manual"] as const;
export type DecisionSource = (typeof DECISION_SOURCES)[number];

/**
 * What a decision counts as when its question alone does not tell. "product" means that the user
 * confirmed a decision that does not answer its title. "resolution" means that the answer went into
 * the decisions that contradicted each other, so the question only keeps the record.
 */
export const DECISION_ROLES = ["product", "resolution"] as const;

export const AUTHORS = ["user", "ai"] as const;
export type Author = (typeof AUTHORS)[number];

export const GLOSSARY_SOURCES = ["manual", "ai"] as const;
export type GlossarySource = (typeof GLOSSARY_SOURCES)[number];

export const CONFLICT_STATUSES = ["open", "dismissed", "resolved", "turned-into-question"] as const;
export type ConflictStatus = (typeof CONFLICT_STATUSES)[number];

export const CONFLICT_SIDES = ["A", "B"] as const;
export type ConflictSide = (typeof CONFLICT_SIDES)[number];

export const VERIFICATION_STATUSES = ["waiting", "done", "rejected"] as const;
export type VerificationStatus = (typeof VERIFICATION_STATUSES)[number];
export const VERIFICATION_STATUS_LABELS: Record<VerificationStatus, string> = {
  waiting: "Laukia",
  done: "Padaryta",
  rejected: "Atmesta",
};

export const ATTACHMENT_OWNER_KINDS = [
  "description",
  "verification",
  "comment",
  "thumbnail",
] as const;
export type AttachmentOwnerKind = (typeof ATTACHMENT_OWNER_KINDS)[number];

/** What a technology decision is about. */
export const TECHNOLOGY_AREAS = [
  "stack",
  "runtime",
  "storage-sync",
  "libraries",
  "hosting",
  "external-api",
] as const;
export type TechnologyArea = (typeof TECHNOLOGY_AREAS)[number];

export const TECHNOLOGY_AREA_LABELS: Record<TechnologyArea, string> = {
  stack: "Technologijų pagrindas",
  runtime: "Vykdymo aplinka",
  "storage-sync": "Duomenų saugojimas ir sinchronizavimas",
  libraries: "Pagrindinės bibliotekos",
  hosting: "Talpinimas ir diegimas",
  "external-api": "Išoriniai API",
};

/** "linked" means that a question took over, and that question holds the decision. */
export const TECHNOLOGY_ITEM_STATUSES = ["pending", "linked", "rejected", "replaced"] as const;

export const PROPOSAL_KINDS = ["description", "precise", "export"] as const;
export type ProposalKind = (typeof PROPOSAL_KINDS)[number];

export const PROPOSAL_STATUSES = ["pending", "accepted", "rejected"] as const;
export type ProposalStatus = (typeof PROPOSAL_STATUSES)[number];

export const JOB_STATUSES = ["queued", "running", "done", "failed", "stuck", "cancelled"] as const;
export type JobStatus = (typeof JOB_STATUSES)[number];

export const INTERNAL_KINDS = [
  "embeddings",
  "glossary",
  "title",
  "summary",
  "duplicate",
  "topics",
  "image-description",
  "pre-check",
] as const;
export const JOB_KINDS = [
  ...INTERNAL_KINDS,
  "suggestion",
  "idea-discussion",
  "idea-reply",
  "question-generation",
  "question-batch",
  "question-reply",
  "consistency",
  "wording-drift",
  "precise-description",
  "export-regeneration",
  "analysis",
  "technology",
] as const;
export type JobKind = (typeof JOB_KINDS)[number];
