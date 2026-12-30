import { describe, expect, test } from "bun:test";
import { fromStoredIdea, hasImplementationMark, toLegacyStatus } from "@/db/idea-status";
import type { AnalysisReport, Idea, VerificationItem } from "@/db/rows";
import { canonicalPath } from "@/app/router";
import { createBackup, toImportValues } from "@/features/backup/backup";
import {
  archiveIdea,
  loadIdea,
  moveIdeaToStatus,
  restoreIdea,
  saveIdeaState,
} from "@/features/board/idea-store";
import { STORED_IDEA_STATUSES, type StoredIdeaStatus } from "@/shared/statuses";
import { asId, buildIdea, buildItem } from "./builders";
import { createMemoryDb } from "./memory-db";

const URL = "https://example.com/";

/** An idea as the version with seven statuses stored it. */
const storedIdea = (status: StoredIdeaStatus, changes: Partial<Idea> = {}) => ({
  ...buildIdea({ id: asId(status), title: status, ...changes }),
  status,
});
const report = (idea: StoredIdeaStatus) => ({
  id: `report-${idea}`,
  createdAt: "2026-01-01T10:00:00.000Z",
  ideaId: idea,
  reportMarkdown: `Išvados: ${idea}`,
  webSearchEnabled: 0,
  namedTechnologies: "",
});

const seedEveryStatus = () =>
  createMemoryDb({
    idea: STORED_IDEA_STATUSES.map((status) => storedIdea(status, { implementationUrl: URL })),
    analysisReport: STORED_IDEA_STATUSES.map(report),
    verificationItem: STORED_IDEA_STATUSES.map((status) =>
      buildItem({ id: asId(`item-${status}`), ideaId: asId(status) }),
    ),
  });

describe("ideas of the board with seven columns", () => {
  test.each([
    ["idea", "idea", false, false],
    ["questions", "questions", false, false],
    ["ready", "ready", false, true],
    ["analyzing", "ready", false, true],
    ["implementing", "ready", false, true],
    ["done", "done", false, false],
    ["cancelled", "ready", true, true],
  ] as const)("%s opens as %s", async (old, status, isArchived, isImplementing) => {
    const { db, read } = seedEveryStatus();
    const idea = (await loadIdea(db, asId(old)))!;
    expect(idea.status).toBe(status);
    expect(Boolean(idea.isArchived)).toBe(isArchived);
    expect(hasImplementationMark(idea)).toBe(isImplementing);
    expect(idea.implementationUrl).toBe(URL);
    const belongs = ({ ideaId }: { readonly ideaId: string }): boolean => ideaId === old;
    expect(read<AnalysisReport>("analysisReport").filter(belongs)).toHaveLength(1);
    expect(read<VerificationItem>("verificationItem").filter(belongs)).toHaveLength(1);
  });

  test("reading writes nothing, so the version before still finds every status", async () => {
    const { db, read } = seedEveryStatus();
    for (const status of STORED_IDEA_STATUSES) await loadIdea(db, asId(status));
    expect(read<{ status: StoredIdeaStatus }>("idea").map(({ status }) => status)).toEqual([
      ...STORED_IDEA_STATUSES,
    ]);
  });

  test("an implementing idea without a link keeps its mark", () => {
    const state = fromStoredIdea(storedIdea("implementing"));
    expect(hasImplementationMark({ ...state, implementationUrl: null })).toBe(true);
  });

  test("a cancelled idea that never got far opens in the first column", () => {
    expect(fromStoredIdea(storedIdea("cancelled")).status).toBe("idea");
  });

  test("equal positions of joined columns become different", () => {
    const positions = (["ready", "analyzing", "implementing"] as const).map(
      (status) => fromStoredIdea(storedIdea(status)).position,
    );
    expect(positions).toEqual(["a0", "a0V", "a0l"]);
    expect(positions.toSorted()).toEqual(positions);
  });
});

test.each([
  ["idea", "idea"],
  ["questions", "questions"],
  ["ready", "ready"],
  ["implementing", "implementing"],
  ["done", "done"],
  ["cancelled", "cancelled"],
  // The analysis is an action now, so a saved idea keeps only its results.
  ["analyzing", "ready"],
] as const)("a saved %s idea goes back to %s", async (old, expected) => {
  const { db, read } = createMemoryDb({ idea: [storedIdea(old)] });
  const idea = (await loadIdea(db, asId(old)))!;
  saveIdeaState(db, idea.id, idea);
  expect(toLegacyStatus(read<Idea>("idea")[0]!)).toBe(expected);
});

describe("the archive", () => {
  test("gives an idea back in its last status", async () => {
    const { db } = createMemoryDb({ idea: [buildIdea({ status: "questions" })] });
    archiveIdea(db, (await loadIdea(db, asId("idea-1")))!);
    const archived = (await loadIdea(db, asId("idea-1")))!;
    expect(Boolean(archived.isArchived)).toBe(true);
    await restoreIdea(db, archived);
    expect(await loadIdea(db, asId("idea-1"))).toMatchObject({
      status: "questions",
      isArchived: 0,
    });
  });

  test("finds the last status of a cancelled idea in the change history", async () => {
    const { db } = createMemoryDb({
      idea: [storedIdea("cancelled")],
      evolu_history: ["cancelled", "implementing", "idea"].map((value) => ({ value })),
    });
    await restoreIdea(db, (await loadIdea(db, asId("cancelled")))!);
    const idea = (await loadIdea(db, asId("cancelled")))!;
    expect(idea).toMatchObject({ status: "ready", isArchived: 0 });
    expect(hasImplementationMark(idea)).toBe(true);
  });

  test("an idea that is not on the board does not break a move", async () => {
    const { db, read } = createMemoryDb({ idea: [] });
    await moveIdeaToStatus(db, asId("missing"), "done");
    expect(read("idea")).toEqual([]);
  });
});

test("a backup of the old version keeps its statuses on the way in", () => {
  for (const status of STORED_IDEA_STATUSES) {
    const {
      isArchived: _,
      isImplementing: __,
      ...row
    } = storedIdea(status, {
      id: asId("AAAAAAAAAAAAAAAAAAAAAA"),
    });
    expect(toImportValues("idea", row)).toMatchObject({ status, isArchived: null });
  }
});

test("a new backup holds the archive and the implementation mark", async () => {
  const { db } = createMemoryDb({ idea: [storedIdea("cancelled")] });
  const idea = (await loadIdea(db, asId("cancelled")))!;
  const { tables } = createBackup(new Map([["idea", [idea]]]), "2026-01-01T10:00:00.000Z");
  expect(tables.idea![0]).toMatchObject({ status: "idea", isArchived: 1 });
});

test.each([
  ["/idea/abc/analyzing", "/idea/abc"],
  ["/idea/abc/cancelled", "/idea/abc"],
  ["/idea/abc", "/idea/abc"],
  ["/analyzing", "/"],
  ["/archive", "/archyvas"],
  ["/archyvas", "/archyvas"],
  ["/settings/appearance", "/settings/ai"],
])("the address %s leads to %s", (old, current) => {
  expect(canonicalPath(old)).toBe(current);
});
