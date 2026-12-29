import type { Db } from "@/db/evolu";
import { loadIdeaRows } from "@/db/queries";
import type { Idea, Question } from "@/db/rows";
import { buildIdeaContext, resolvedQuestions, type ContextTerm } from "@/features/ai/idea-context";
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
export const imageKey = async (db: Db, idea: Idea) => {
  const images = (await loadIdeaRows(db, "attachment", idea.id)).filter(isIdeaImage);
  return hashText(idea.id + images.map((a) => a.sha256).join(","));
};
export const storeHint = async (kind: string, key: string, text: string) => {
  const cache = await caches.open(contextCache);
  await cache.put("/hint/" + kind + "/" + key, new Response(text));
};
async function readHint(kind: string, key: string) {
  const response = await caches.match("/hint/" + kind + "/" + key, { cacheName: contextCache });
  return response?.text() ?? "";
}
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
/** Only the checklist needs every topic. Global reviews and precise text use all decisions directly. */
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
      const value = await readHint(k, k === "image-description" ? await imageKey(db, idea) : key);
      return value ? k + ": " + value : "";
    }),
  );
  return [
    buildIdeaContext({
      idea,
      questions: related(questions, focus || idea.descriptionMarkdown, order),
      glossary,
    }),
    "Covered topics (do not repeat):",
    ...questions.map((q) => "- [" + q.status + "] " + q.title),
    ...hints.filter(Boolean),
  ].join("\n");
}
