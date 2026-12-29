import type { Db } from "@/db/evolu";
import { Schema, type TableName } from "@/db/schema";

type Row = Record<string, unknown> & { readonly id: string };
type Tables = Partial<Record<string, ReadonlyArray<object>>>;

const CREATED_AT = "2026-01-01T10:00:00.000Z";

/** Evolu reads a column that nobody wrote as null. */
const emptyRow = (table: string): object =>
  Object.fromEntries(Object.keys(Schema[table as TableName]).map((column) => [column, null]));

/** Keeps rows in memory. It reads only the table name of a query, so one idea is all it holds. */
export const createMemoryDb = (initial: Tables) => {
  const tables = new Map<string, Row[]>(
    Object.entries(initial).map(([table, rows]) => [table, structuredClone(rows) as Row[]]),
  );
  const rowsOf = (table: string): Row[] => tables.get(table) ?? [];
  let nextId = 1;
  const db = {
    appOwner: { id: "owner" },
    loadQuery: async (query: string) =>
      rowsOf(/from \\?"(\w+)/.exec(query)?.[1] ?? "").filter(({ isDeleted }) => !isDeleted),
    update: (table: string, { id, ...values }: Row) =>
      void tables.set(
        table,
        rowsOf(table).map((row) => (row.id === id ? { ...row, ...values } : row)),
      ),
    insert: (table: string, values: object) => {
      const id = `${table}-new-${nextId++}`;
      tables.set(table, [
        ...rowsOf(table),
        { ...emptyRow(table), createdAt: CREATED_AT, ...values, id },
      ]);
      return { id };
    },
    upsert: (table: string, { id, ...values }: Row) => {
      const known = rowsOf(table).find((row) => row.id === id);
      const row = { ...(known ?? { ...emptyRow(table), createdAt: CREATED_AT }), ...values, id };
      tables.set(table, [...rowsOf(table).filter((other) => other.id !== id), row]);
      return { id };
    },
  } as unknown as Db;
  const read = <T>(table: string): T[] =>
    rowsOf(table).filter(({ isDeleted }) => !isDeleted) as unknown as T[];
  return { db, read };
};
