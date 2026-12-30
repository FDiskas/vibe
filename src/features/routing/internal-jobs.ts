import { z } from "zod";
import { loadIdeaRows } from "@/db/queries";
import type { Question } from "@/db/rows";
import { LENGTHS } from "@/features/ai/answer-lengths";
import {
  buildCompactContext,
  buildDecisionContext,
  buildIdeaContext,
  resolvedQuestions,
  summarizeDecision,
  type IdeaContextInput,
} from "@/features/ai/idea-context";
import { loadIdeaImages } from "@/features/attachments/ai-images";
import { loadIdea } from "@/features/board/idea-store";
import type { JobHandler } from "@/features/jobs/job-runner";
import type { JobKind } from "@/shared/statuses";
import { CONTRADICTION_RULE } from "@/features/consistency/consistency-answer";
import { buildDecisionSet, labelsOfQuestions } from "@/features/consistency/decision-set";
import { changedDecisionIds } from "@/features/consistency/consistency-freshness";
import {
  related as relatedDecisions,
  currentKey,
  decisionLine,
  imageKey,
  rankVectors,
  storeHint,
} from "./context";

const instructions: Record<string, string> = {
  glossary:
    "List the canonical domain terms that the glossary does not have yet. Names only, no definitions.",
  title: "Write a single index title.",
  summary: "Summarize constraints and edge cases for future prompts.",
  duplicate: "List duplicate question topics by title. Empty if none.",
  topics: "Return tags for the topics already covered.",
  "pre-check": `Compare the changed decisions with the others. List possible contradictions for review.\n${CONTRADICTION_RULE}`,
  "image-description":
    "Describe the reference images once. Preserve concrete layout, text and interaction details.",
};

/** Tags and checks of topics need no details. Only a comparison must apply the definitions. */
const contextBuilders: Partial<Record<JobKind, (input: IdeaContextInput) => string>> = {
  title: buildCompactContext,
  duplicate: buildCompactContext,
  topics: buildCompactContext,
  glossary: buildDecisionContext,
  summary: buildDecisionContext,
};

/** Like the full check, it compares only decisions. */
const preCheckContext = (
  questions: ReadonlyArray<Question>,
  changedIds: ReadonlyArray<string>,
): string => {
  const set = buildDecisionSet(questions);
  const labels = labelsOfQuestions(set, changedIds);
  return set.text + (labels.length > 0 ? `\n\nChanged labels: ${labels.join(", ")}` : "");
};

export const internalJob: JobHandler = async ({ db, ideaId, kind, ask }) => {
  const [idea, questions, glossary] = await Promise.all([
    loadIdea(db, ideaId),
    loadIdeaRows(db, "question", ideaId),
    loadIdeaRows(db, "glossaryTerm", ideaId),
  ]);
  if (!idea) return;
  const key = await currentKey(idea, questions);
  if (kind === "embeddings") {
    const decided = resolvedQuestions(questions);
    const sentences = [idea.title + " " + idea.descriptionMarkdown, ...decided.map(decisionLine)];
    const { vectors, related } = await ask({
      name: "related_decisions",
      sentences,
      instructions:
        "Rank the four most relevant decisions for this product. Return their zero-based indices in related, with vectors null.",
      schema: z.object({
        vectors: z.array(z.array(z.number())).nullable(),
        related: z.array(z.number()).nullable(),
      }),
      check: (r) =>
        r.vectors?.length === sentences.length ||
        r.related?.every((i) => Number.isInteger(i) && i >= 0 && i < sentences.length - 1)
          ? null
          : "Invalid ranking",
      context:
        sentences[0] +
        "\n" +
        decided.map((question, i) => `${i} ${summarizeDecision(question)}`).join("\n"),
    });
    const ranked = vectors ? rankVectors(vectors) : (related ?? []);
    await storeHint(kind, key, JSON.stringify(ranked));
    return { found: ranked.length };
  }
  const visual = kind === "image-description";
  const hintKey = visual ? await imageKey(db, idea) : key;
  const images = visual ? await loadIdeaImages(db, ideaId) : [];
  if (visual && !images.length) throw new Error("Nėra tinkamų vaizdų.");
  const changed =
    kind === "pre-check"
      ? changedDecisionIds(questions, await loadIdeaRows(db, "jobLog", ideaId))
      : [];
  const changes = resolvedQuestions(questions).filter((q) => changed.includes(q.id));
  const subset = changes.length
    ? [
        ...new Set([
          ...changes,
          ...relatedDecisions(questions, changes.map(decisionLine).join(" ")),
        ]),
      ]
    : questions;
  const contextOf = (): string => {
    if (visual) return "Reference images";
    if (kind === "pre-check") return preCheckContext(subset, changed);
    return (contextBuilders[kind] ?? buildIdeaContext)({ idea, questions, glossary });
  };
  const { notes } = await ask({
    name: kind.replaceAll("-", "_"),
    images,
    instructions: instructions[kind]!,
    context: contextOf(),
    schema: z.object({ notes: z.array(z.string().describe(LENGTHS.note)) }),
  });
  const found = notes.filter((note) => note.trim());
  await storeHint(kind, hintKey, found.join(" | "));
  return { found: found.length };
};
