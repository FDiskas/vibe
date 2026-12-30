import type { Db } from "@/db/evolu";
import { loadIdeaRows } from "@/db/queries";
import type { Idea, Question } from "@/db/rows";
import type { IdeaId } from "@/db/schema";
import {
  buildCompactContext,
  resolvedQuestions,
  type ContextTerm,
} from "@/features/ai/idea-context";
import { readableImagesOf } from "@/features/attachments/ai-images";
import { isIdeaImage } from "@/features/attachments/attachment-store";
import { hashText } from "@/lib/hash";
import { INTERNAL_KINDS } from "@/shared/statuses";

export const contextCache = "ai-context-v1";
export const decisionLine = (q: Question) => q.title + " " + (q.decisionMarkdown ?? "");
export const currentKey = async (idea: Idea, questions: readonly Question[]) =>
  hashText(
    JSON.stringify([
      idea.id,
      idea.title,
      idea.descriptionMarkdown,
      questions.map((q) => [q.id, q.status, decisionLine(q)]),
    ]),
  );
export const imageKey = async (db: Db, ideaId: IdeaId) => {
  const images = (await loadIdeaRows(db, "attachment", ideaId)).filter(isIdeaImage);
  return hashText(ideaId + images.map((a) => a.sha256).join(","));
};
export const storeHint = async (kind: string, key: string, text: string) => {
  const cache = await caches.open(contextCache);
  await cache.put("/hint/" + kind + "/" + key, new Response(text));
};
const findHint = (kind: string, key: string) =>
  caches.match("/hint/" + kind + "/" + key, { cacheName: contextCache });
async function readHint(kind: string, key: string) {
  const response = await findHint(kind, key);
  return response?.text() ?? "";
}
/** False without a readable image, and when this device already has the notes of these images. */
export const needsImageNotes = async (db: Db, ideaId: IdeaId): Promise<boolean> => {
  const images = readableImagesOf(await loadIdeaRows(db, "attachment", ideaId));
  if (images.length === 0) return false;
  return !(await findHint("image-description", await imageKey(db, ideaId)));
};
const words = (s: string) => new Set(s.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu));
export function related(
  questions: readonly Question[],
  query: string,
  order: readonly number[] = [],
) {
  const terms = words(query);
  const ranked = resolvedQuestions(questions).map((question, i) => {
    const overlap = [...words(decisionLine(question))].filter((w) => terms.has(w)).length;
    const position = order.indexOf(i);
    return { question, score: overlap + (position < 0 ? 0 : 5 / (position + 1)) };
  });
  return ranked
    .filter((x) => x.score > 0)
    .toSorted((a, b) => b.score - a.score)
    .slice(0, 4)
    .map((x) => x.question);
}
export function rankVectors([query, ...rest]: number[][]) {
  if (!query) return [];
  return rest
    .map((vector, i) => ({ i, score: vector.reduce((sum, n, j) => sum + n * (query[j] ?? 0), 0) }))
    .toSorted((a, b) => b.score - a.score)
    .slice(0, 4)
    .map((x) => x.i);
}
/** Definitions stay in the glossary, also those that an older version of the job added. */
const withoutDefinitions = (hint: string): string =>
  hint
    .split(" | ")
    .map((note) => note.split(/:\s| [–-] /, 1)[0])
    .join(", ");

/** One line for each decision. Global reviews and precise text use all decisions directly. */
export async function focusedContext(
  db: Db,
  idea: Idea,
  questions: readonly Question[],
  glossary: readonly ContextTerm[],
  focus = "",
) {
  const key = await currentKey(idea, questions);
  const order = JSON.parse((await readHint("embeddings", key)) || "[]") as number[];
  const hints = await Promise.all(
    INTERNAL_KINDS.filter((k) => k !== "embeddings").map(async (k) => {
      const value = await readHint(
        k,
        k === "image-description" ? await imageKey(db, idea.id) : key,
      );
      return value ? `${k}: ${k === "glossary" ? withoutDefinitions(value) : value}` : "";
    }),
  );
  return [
    buildCompactContext({
      idea,
      questions,
      glossary,
      related: related(questions, focus || idea.descriptionMarkdown, order),
    }),
    ...hints.filter(Boolean),
  ].join("\n");
}
