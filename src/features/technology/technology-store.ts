import { createIdFromString } from "@evolu/common";
import type { Db } from "@/db/evolu";
import { loadIdeaRows } from "@/db/queries";
import type { Question, TechnologyItem } from "@/db/rows";
import type { IdeaId, QuestionId, TechnologyItemId } from "@/db/schema";
import { lastPosition, nowIso, positionBetween, toFlag } from "@/db/values";
import { announce } from "@/features/automation/events";
import { loadIdea, moveIdeaToStatus } from "@/features/board/idea-store";
import { addQuestion } from "@/features/questions/question-store";
import { normalizeText } from "@/lib/text";
import { TECHNOLOGY_AREA_LABELS } from "@/shared/statuses";
import {
  closedAreas,
  listLines,
  type NamedTechnology,
  type TechnologyAnswer,
} from "./technology-answer";

/** The same item always gives the same question, also after a double click or on two devices. */
const questionIdOf = ({ id }: Pick<TechnologyItem, "id">): QuestionId =>
  createIdFromString<"Question">(`technology:${id}`);

const describeItem = ({ alternativesMarkdown, sourcesMarkdown }: TechnologyItem): string =>
  [
    `Alternatyvos:\n\n${alternativesMarkdown}`,
    ...(sourcesMarkdown ? [`Šaltiniai:\n\n${sourcesMarkdown}`] : []),
  ].join("\n\n");

/** New items replace the ones that still wait in the same areas. Answered items stay. */
const saveRecommendation = async (
  db: Db,
  ideaId: IdeaId,
  { named, recommendation }: TechnologyAnswer,
): Promise<void> => {
  const [items, questions] = await Promise.all([
    loadIdeaRows(db, "technologyItem", ideaId),
    loadIdeaRows(db, "question", ideaId),
  ]);
  const renewed = new Set([
    ...recommendation.map(({ area }) => area),
    ...closedAreas(named, { questions }),
  ]);
  for (const { id, area, status } of items)
    if (status === "pending" && renewed.has(area))
      db.update("technologyItem", { id, status: "replaced" });
  let position = lastPosition(items);
  for (const { area, choice, tradeOff, alternatives, sources } of recommendation) {
    db.insert("technologyItem", {
      ideaId,
      area,
      choice,
      reason: tradeOff,
      alternativesMarkdown: listLines(alternatives),
      sourcesMarkdown: sources.length > 0 ? listLines(sources) : null,
      status: "pending",
      position,
    });
    position = positionBetween(position, null);
  }
};

/** Only an idea in the analysis goes back. The user may already have moved it further. */
export const returnToQuestions = async (db: Db, ideaId: IdeaId): Promise<void> => {
  const idea = await loadIdea(db, ideaId);
  if (idea?.status === "analyzing") await moveIdeaToStatus(db, ideaId, "questions");
};

const blockerTitle = ({ name }: Pick<NamedTechnology, "name">): string =>
  `Kuo pakeisti „${name.trim()}“?`;

/** One question at a time: the next blocker gets its question from the next analysis. */
const askAboutBlocker = async (
  db: Db,
  ideaId: IdeaId,
  blockers: ReadonlyArray<NamedTechnology>,
): Promise<void> => {
  const questions = await loadIdeaRows(db, "question", ideaId);
  const asked = new Set(questions.map(({ title }) => normalizeText(title)));
  const blocker = blockers.find((entry) => !asked.has(normalizeText(blockerTitle(entry))));
  if (!blocker) return;
  const { area, finding, replacement, sources } = blocker;
  await addQuestion(db, ideaId, {
    title: blockerTitle(blocker),
    bodyMarkdown: [finding.trim(), ...(sources.length > 0 ? [listLines(sources)] : [])].join(
      "\n\n",
    ),
    suggestedDecisionMarkdown: replacement?.trim() || null,
    technologyArea: area,
    adrReason: finding.trim(),
  });
};

export const applyTechnology = async (
  db: Db,
  ideaId: IdeaId,
  technology: TechnologyAnswer,
): Promise<void> => {
  await saveRecommendation(db, ideaId, technology);
  const blockers = technology.named.filter(({ isBlocker }) => isBlocker);
  if (blockers.length === 0) return;
  await askAboutBlocker(db, ideaId, blockers);
  await returnToQuestions(db, ideaId);
};

/** An accepted item becomes a normal decision with its reason, so every later step uses it. */
export const acceptItems = (
  db: Db,
  items: ReadonlyArray<TechnologyItem>,
  questions: ReadonlyArray<Pick<Question, "position">>,
): void => {
  let position = lastPosition(questions);
  for (const item of items) {
    const { id, ideaId, area, choice, reason, isEdited } = item;
    const questionId = questionIdOf(item);
    db.upsert("question", {
      id: questionId,
      ideaId,
      title: TECHNOLOGY_AREA_LABELS[area],
      bodyMarkdown: describeItem(item),
      status: "resolved",
      decisionMarkdown: choice,
      decisionSource: isEdited ? "manual" : "ai-suggested",
      technologyArea: area,
      adrReason: reason,
      position,
      resolvedAt: nowIso(),
    });
    db.update("technologyItem", { id, status: "linked", questionId });
    position = positionBetween(position, null);
  }
  const ideaId = items[0]?.ideaId;
  if (ideaId) announce({ event: "decision-saved", ideaId });
};

const setItemStatus = (
  db: Db,
  items: ReadonlyArray<Pick<TechnologyItem, "id">>,
  status: "pending" | "rejected",
): void => {
  for (const { id } of items) db.update("technologyItem", { id, status });
};

export const rejectItems = (db: Db, items: ReadonlyArray<Pick<TechnologyItem, "id">>): void =>
  setItemStatus(db, items, "rejected");

export const restoreItems = (db: Db, items: ReadonlyArray<Pick<TechnologyItem, "id">>): void =>
  setItemStatus(db, items, "pending");

export const editItem = (
  db: Db,
  id: TechnologyItemId,
  { choice, reason }: Pick<TechnologyItem, "choice" | "reason">,
): void => {
  db.update("technologyItem", { id, choice, reason, isEdited: toFlag(true) });
};

/** Runs only after the user confirms it. The decision then follows the usual discussion. */
export const turnItemIntoQuestion = async (db: Db, item: TechnologyItem): Promise<void> => {
  const { id, ideaId, area, choice, reason } = item;
  const questionId = questionIdOf(item);
  const questions = await loadIdeaRows(db, "question", ideaId);
  db.upsert("question", {
    id: questionId,
    ideaId,
    title: `${TECHNOLOGY_AREA_LABELS[area]}: ką rinktis vietoj „${choice}“?`,
    bodyMarkdown: [reason, describeItem(item)].join("\n\n"),
    status: "open",
    technologyArea: area,
    position: lastPosition(questions),
  });
  db.update("technologyItem", { id, status: "linked", questionId });
  await returnToQuestions(db, ideaId);
};
