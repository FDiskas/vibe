import { FiniteNumber, id, nullOr, SqliteBoolean, String as Text } from "@evolu/common";
import { z } from "zod";
import {
  ATTACHMENT_OWNER_KINDS,
  AUTHORS,
  CONFLICT_SIDES,
  CONFLICT_STATUSES,
  DECISION_ROLES,
  DECISION_SOURCES,
  GLOSSARY_SOURCES,
  JOB_KINDS,
  JOB_STATUSES,
  PROPOSAL_KINDS,
  PROPOSAL_STATUSES,
  QUESTION_STATUSES,
  STORED_IDEA_STATUSES,
  TECHNOLOGY_AREAS,
  TECHNOLOGY_ITEM_STATUSES,
  VERIFICATION_STATUSES,
} from "@/shared/statuses";
import { PROVIDER_IDS } from "@/shared/providers";

export const IdeaId = id("Idea");
export type IdeaId = typeof IdeaId.Output;
export const QuestionId = id("Question");
export type QuestionId = typeof QuestionId.Output;
export const CommentId = id("Comment");
export type CommentId = typeof CommentId.Output;
export const IdeaCommentId = id("IdeaComment");
export type IdeaCommentId = typeof IdeaCommentId.Output;
export const GlossaryTermId = id("GlossaryTerm");
export type GlossaryTermId = typeof GlossaryTermId.Output;
export const ConflictId = id("Conflict");
export type ConflictId = typeof ConflictId.Output;
export const VerificationItemId = id("VerificationItem");
export type VerificationItemId = typeof VerificationItemId.Output;
export const AttachmentId = id("Attachment");
export type AttachmentId = typeof AttachmentId.Output;
export const AttachmentChunkId = id("AttachmentChunk");
export type AttachmentChunkId = typeof AttachmentChunkId.Output;
export const JobLogId = id("JobLog");
export type JobLogId = typeof JobLogId.Output;
export const SettingId = id("Setting");
export type SettingId = typeof SettingId.Output;
export const CredentialId = id("Credential");
export type CredentialId = typeof CredentialId.Output;
export const ProposalId = id("Proposal");
export type ProposalId = typeof ProposalId.Output;
export const AnalysisReportId = id("AnalysisReport");
export type AnalysisReportId = typeof AnalysisReportId.Output;
export const TechnologyItemId = id("TechnologyItem");
export type TechnologyItemId = typeof TechnologyItemId.Output;
export const PriceSnapshotId = id("PriceSnapshot");
export type PriceSnapshotId = typeof PriceSnapshotId.Output;

const NullableText = nullOr(Text);
const NullableNumber = nullOr(FiniteNumber);
const NullableBoolean = nullOr(SqliteBoolean);

/** Evolu sets `createdAt` itself, so an imported backup keeps the original time here. */
const restorable = { importedCreatedAt: NullableText };

export const Schema = {
  idea: {
    id: IdeaId,
    title: Text,
    descriptionMarkdown: Text,
    /** Read it through `toRows`, which translates the statuses of earlier versions. */
    status: z.enum(STORED_IDEA_STATUSES),
    position: Text,
    isArchived: NullableBoolean,
    /** Null while the user never set the mark. Then a saved implementation link sets it. */
    isImplementing: NullableBoolean,
    implementationUrl: NullableText,
    implementationNotes: NullableText,
    acceptedPromptMarkdown: NullableText,
    acceptedPromptStale: NullableBoolean,
    /** Set while the app itself wrote the title. A title that the user typed stays. */
    isTitleGenerated: NullableBoolean,
    /** The decision set that the last status belongs to, so the app never repeats a move that was undone. */
    settledKey: NullableText,
    /** Set when the user goes on without the feasibility analysis. */
    isAnalysisSkipped: NullableBoolean,
    /** When the user first copied or downloaded the export. */
    exportedAt: NullableText,
    ...restorable,
  },
  question: {
    id: QuestionId,
    ideaId: IdeaId,
    title: Text,
    bodyMarkdown: Text,
    status: z.enum(QUESTION_STATUSES),
    decisionMarkdown: NullableText,
    decisionSource: z.enum(DECISION_SOURCES).nullable(),
    suggestedDecisionMarkdown: NullableText,
    suggestedCancelReason: NullableText,
    needsReview: NullableBoolean,
    position: Text,
    resolvedAt: NullableText,
    /** Set for a decision about how to build the product. Null for a product decision. */
    technologyArea: z.enum(TECHNOLOGY_AREAS).nullable(),
    /** Marks a hard-to-reverse decision (ADR) and holds its reason. */
    adrReason: NullableText,
    /** Null while the title and the decision tell enough. */
    decisionRole: z.enum(DECISION_ROLES).nullable(),
    /** The choices of the question. Null for older questions, whose choices stand in the text. */
    optionsJson: NullableText,
    /** Set while an open question waits because the user skipped it. */
    postponedAt: NullableText,
    /** True when the user took the recommended choice unchanged. Null for older decisions. */
    isRecommendationAccepted: NullableBoolean,
    ...restorable,
  },
  comment: {
    id: CommentId,
    questionId: QuestionId,
    author: z.enum(AUTHORS),
    bodyMarkdown: Text,
    isAcceptedDecision: NullableBoolean,
    ...restorable,
  },
  ideaComment: {
    id: IdeaCommentId,
    ideaId: IdeaId,
    author: z.enum(AUTHORS),
    bodyMarkdown: Text,
    ...restorable,
  },
  glossaryTerm: {
    id: GlossaryTermId,
    ideaId: IdeaId,
    term: Text,
    definitionMarkdown: Text,
    source: z.enum(GLOSSARY_SOURCES),
    ...restorable,
  },
  conflict: {
    id: ConflictId,
    ideaId: IdeaId,
    statementA: Text,
    statementB: Text,
    sourceA: Text,
    sourceB: Text,
    status: z.enum(CONFLICT_STATUSES),
    /** What the resolution changed, for an undo. */
    resolutionJson: NullableText,
    /** Set when the model was not sure. Then it is a question to verify and blocks nothing. */
    isUncertain: NullableBoolean,
    /** What the two statements are about, in plain words. */
    topic: NullableText,
    recommendedSide: z.enum(CONFLICT_SIDES).nullable(),
    recommendedReason: NullableText,
    ...restorable,
  },
  verificationItem: {
    id: VerificationItemId,
    ideaId: IdeaId,
    title: Text,
    detailMarkdown: Text,
    fixPromptMarkdown: Text,
    status: z.enum(VERIFICATION_STATUSES),
    position: Text,
    ...restorable,
  },
  proposal: {
    id: ProposalId,
    ideaId: IdeaId,
    kind: z.enum(PROPOSAL_KINDS),
    bodyMarkdown: Text,
    status: z.enum(PROPOSAL_STATUSES),
    /** Fingerprint of the decisions that a precise description was built from. */
    decisionsKey: NullableText,
    ...restorable,
  },
  analysisReport: {
    id: AnalysisReportId,
    ideaId: IdeaId,
    reportMarkdown: Text,
    blockersMarkdown: NullableText,
    webSearchEnabled: SqliteBoolean,
    /** The check of the technologies that the idea names. */
    technologyMarkdown: NullableText,
    technologyBlockersMarkdown: NullableText,
    /** Set when the user has read the report, so it opens collapsed. */
    reviewedAt: NullableText,
    /** One name on each line. Null when the analysis did not look at technologies. */
    namedTechnologies: NullableText,
    ...restorable,
  },
  technologyItem: {
    id: TechnologyItemId,
    ideaId: IdeaId,
    area: z.enum(TECHNOLOGY_AREAS),
    choice: Text,
    /** The trade-off against the alternatives. */
    reason: Text,
    alternativesMarkdown: Text,
    /** The alternatives with their trade-offs. Null for older items, which only name them. */
    alternativesJson: NullableText,
    sourcesMarkdown: NullableText,
    status: z.enum(TECHNOLOGY_ITEM_STATUSES),
    isEdited: NullableBoolean,
    questionId: nullOr(QuestionId),
    position: Text,
    ...restorable,
  },
  attachment: {
    id: AttachmentId,
    ideaId: IdeaId,
    ownerKind: z.enum(ATTACHMENT_OWNER_KINDS),
    /** The id of the idea, verification item, comment or attachment that this file belongs to. */
    attachedToId: Text,
    fileName: Text,
    mimeType: Text,
    byteSize: FiniteNumber,
    sha256: Text,
    width: NullableNumber,
    height: NullableNumber,
    thumbnailAttachmentId: nullOr(AttachmentId),
    /** Set only when a smaller copy is stored. They describe the file that the user picked. */
    originalByteSize: NullableNumber,
    originalSha256: NullableText,
    ...restorable,
  },
  attachmentChunk: {
    id: AttachmentChunkId,
    /** Derived from the sha256, so identical files share one set of chunks. */
    attachmentId: AttachmentId,
    index: FiniteNumber,
    dataBase64: Text,
    ...restorable,
  },
  jobLog: {
    id: JobLogId,
    ideaId: nullOr(IdeaId),
    targetId: NullableText,
    deviceId: Text,
    jobKind: z.enum([...JOB_KINDS, "replay"]),
    attempt: FiniteNumber,
    status: z.enum(JOB_STATUSES),
    queuedAt: Text,
    startedAt: NullableText,
    finishedAt: NullableText,
    durationMs: NullableNumber,
    /** Characters that all requests of the job sent. */
    contextChars: NullableNumber,
    /** Characters that the provider answered. */
    outputChars: NullableNumber,
    /** Time that the job waited for the provider. */
    responseMs: NullableNumber,
    errorName: NullableText,
    errorMessage: NullableText,
    note: NullableText,
    routeJson: NullableText,
    callsJson: NullableText,
    /** What a check found, and the version of the decision set that it ran on. */
    resultJson: NullableText,
    ...restorable,
  },
  setting: {
    id: SettingId,
    key: Text,
    value: Text,
    ...restorable,
  },
  /** The history of OpenRouter prices. A new price adds a row and never changes an old one. */
  priceSnapshot: {
    id: PriceSnapshotId,
    model: Text,
    since: Text,
    /** Dollars for a million tokens. */
    quoteJson: Text,
    ...restorable,
  },
  /** Synced end-to-end encrypted. Must never reach a backup, an export or a log. */
  credential: {
    id: CredentialId,
    provider: z.enum(PROVIDER_IDS),
    secret: Text,
    baseUrl: NullableText,
    authKind: z.enum(["api-key", "oauth"]),
  },
};

export type AppSchema = typeof Schema;
export type TableName = keyof AppSchema;
