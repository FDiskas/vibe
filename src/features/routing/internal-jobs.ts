import { z } from "zod";
import { loadIdeaRows } from "@/db/queries";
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
  "pre-check":
    "Compare the marked changes against previous decisions. List possible contradictions for review.",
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
  const changes = questions.filter((q) => changed.includes(q.id));
  const subset = changes.length
    ? [
        ...new Set([
          ...changes,
          ...relatedDecisions(questions, changes.map(decisionLine).join(" ")),
        ]),
      ]
    : questions;
  const context = visual
    ? "Reference images"
    : (contextBuilders[kind] ?? buildIdeaContext)({ idea, questions: subset, glossary }) +
      (changed.length
        ? "\nChanged: " +
          questions
            .filter((q) => changed.includes(q.id))
            .map((q) => q.title)
            .join(", ")
        : "");
  const { notes } = await ask({
    name: kind.replaceAll("-", "_"),
    images,
    instructions: instructions[kind]!,
    context,
    schema: z.object({ notes: z.array(z.string().describe(LENGTHS.note)) }),
  });
  const found = notes.filter((note) => note.trim());
  await storeHint(kind, hintKey, found.join(" | "));
  return { found: found.length };
};
