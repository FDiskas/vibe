import { sqliteTrue } from "@evolu/common";
import { useMemo } from "react";
import { createQuery, useQuery, type Db } from "./evolu";
import { toRows, type RowOf } from "./rows";
import type { AttachmentId, IdeaId, QuestionId, TableName } from "./schema";

/** Tables whose rows belong to one idea. */
type IdeaTable = {
  [T in TableName]: RowOf<T> extends { readonly ideaId: IdeaId | null } ? T : never;
}[TableName];

const memoize = <Key extends string, Value>(create: (key: Key) => Value) => {
  const cache = new Map<Key, Value>();
  return (key: Key): Value => {
    const cached = cache.get(key);
    if (cached !== undefined) return cached;
    const value = create(key);
    cache.set(key, value);
    return value;
  };
};

const allRowsQuery = memoize((table: TableName) =>
  createQuery((db) => db.selectFrom(table).selectAll().where("isDeleted", "is not", sqliteTrue)),
);

const ideaRowsQueries = memoize((table: IdeaTable) =>
  memoize((ideaId: IdeaId) =>
    createQuery((db) =>
      db
        .selectFrom(table)
        .selectAll()
        .where("ideaId", "=", ideaId)
        .where("isDeleted", "is not", sqliteTrue),
    ),
  ),
);

const questionCommentsQuery = memoize((questionId: QuestionId) =>
  createQuery((db) =>
    db
      .selectFrom("comment")
      .selectAll()
      .where("questionId", "=", questionId)
      .where("isDeleted", "is not", sqliteTrue),
  ),
);

/** One query for all questions, so a new question does not suspend the page to load its comments. */
const ideaQuestionCommentsQuery = memoize((ideaId: IdeaId) =>
  createQuery((db) =>
    db
      .selectFrom("comment")
      .selectAll()
      .where("questionId", "in", (query) =>
        query.selectFrom("question").select("question.id").where("question.ideaId", "=", ideaId),
      )
      .where("isDeleted", "is not", sqliteTrue),
  ),
);

const chunksQuery = memoize((contentId: AttachmentId) =>
  createQuery((db) =>
    db
      .selectFrom("attachmentChunk")
      .selectAll()
      .where("attachmentId", "=", contentId)
      .where("isDeleted", "is not", sqliteTrue),
  ),
);

/** Chunk sizes without their data, for progress and statistics. */
const chunkIndexQuery = createQuery((db) =>
  db
    .selectFrom("attachmentChunk")
    .select(["id", "attachmentId", "index"])
    .where("isDeleted", "is not", sqliteTrue),
);

const deletedIdeasQuery = createQuery((db) =>
  db.selectFrom("idea").selectAll().where("isDeleted", "is", sqliteTrue),
);

export const useAllRows = <T extends TableName>(table: T): RowOf<T>[] => {
  const rows = useQuery(allRowsQuery(table));
  return useMemo(() => toRows(table, rows), [table, rows]);
};

export const useIdeaRows = <T extends IdeaTable>(table: T, ideaId: IdeaId): RowOf<T>[] => {
  const rows = useQuery(ideaRowsQueries(table)(ideaId));
  return useMemo(() => toRows(table, rows), [table, rows]);
};

/** Comments of every question of an idea. */
export const useIdeaQuestionComments = (ideaId: IdeaId): RowOf<"comment">[] => {
  const rows = useQuery(ideaQuestionCommentsQuery(ideaId));
  return useMemo(() => toRows("comment", rows), [rows]);
};

export const useDeletedIdeas = (): RowOf<"idea">[] => {
  const rows = useQuery(deletedIdeasQuery);
  return useMemo(() => toRows("idea", rows), [rows]);
};

export const useChunkCounts = (): ReadonlyMap<string, number> => {
  const rows = useQuery(chunkIndexQuery);
  return useMemo(() => {
    const counts = new Map<string, number>();
    for (const { attachmentId } of rows) {
      if (attachmentId) counts.set(attachmentId, (counts.get(attachmentId) ?? 0) + 1);
    }
    return counts;
  }, [rows]);
};

export const loadAllRows = async <T extends TableName>(db: Db, table: T): Promise<RowOf<T>[]> =>
  toRows(table, await db.loadQuery(allRowsQuery(table), { cache: false }));

export const loadIdeaRows = async <T extends IdeaTable>(
  db: Db,
  table: T,
  ideaId: IdeaId,
): Promise<RowOf<T>[]> =>
  toRows(table, await db.loadQuery(ideaRowsQueries(table)(ideaId), { cache: false }));

export const loadQuestionComments = async (
  db: Db,
  questionId: QuestionId,
): Promise<RowOf<"comment">[]> =>
  toRows("comment", await db.loadQuery(questionCommentsQuery(questionId), { cache: false }));

export const loadChunks = async (
  db: Db,
  contentId: AttachmentId,
): Promise<RowOf<"attachmentChunk">[]> =>
  toRows("attachmentChunk", await db.loadQuery(chunksQuery(contentId), { cache: false }));
