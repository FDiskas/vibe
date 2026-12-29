/** The idea "Notes" from the debug logs, where the same warning came back after each answer. */
import { describe, expect, test } from "bun:test";
import type { Conflict, Question } from "@/db/rows";
import { RepeatedFailureError } from "@/features/ai/answer-cache";
import { InvalidAiAnswerError } from "@/features/ai/run-ai-task";
import { dismissConflict } from "@/features/consistency/conflict-store";
import { checkConsistency } from "@/features/consistency/consistency-job";
import { openConflicts } from "@/features/consistency/open-conflicts";
import { chooseWinner, turnIntoQuestion } from "@/features/consistency/resolve-conflict";
import { undoResolution } from "@/features/consistency/undo-resolution";
import { isFromCache } from "@/features/costs/ledger";
import { createJobAsk, type JobUsage } from "@/features/jobs/job-ai";
import type { FollowUp } from "@/features/routing/route";
import { asId, buildIdea, buildJob, buildQuestion, buildTerm, NO_PRICING } from "./builders";
import { useFakeWorker } from "./fake-worker";
import { createMemoryDb } from "./memory-db";

const LOCAL_MODEL = "onnx-community/Qwen3.5-4B-ONNX-OPT";
const IDEA_ID = buildIdea().id;

const SYNC = "Užrašai sinchronizuojami per serverį.";
const OFFLINE = "Užrašai niekada nepalieka įrenginio.";
const NOTHING_DECIDED = "No decisions have been made yet.";

const sync = buildQuestion({
  id: asId("sync"),
  title: "Kaip sinchronizuoti?",
  decisionMarkdown: SYNC,
});
const privacy = buildQuestion({
  id: asId("privacy"),
  title: "Kur saugomi užrašai?",
  decisionMarkdown: OFFLINE,
});
const meta = buildQuestion({
  id: asId("meta"),
  title: "Kokie sprendimai jau priimti?",
  decisionMarkdown: NOTHING_DECIDED,
});
const conflict = { statementA: SYNC, labelA: "Q1", statementB: OFFLINE, labelB: "Q2" };
const REAL_CONFLICT = { conflicts: [conflict], affectedLabels: [], confidence: 0.9 };

const createNotes = (questions: ReadonlyArray<Question>) =>
  createMemoryDb({
    idea: [buildIdea({ title: "Notes", descriptionMarkdown: "Paprasti užrašai." })],
    question: questions,
    glossaryTerm: [buildTerm()],
    conflict: [],
  });
type Notes = ReturnType<typeof createNotes>;

const conflictsOf = ({ read }: Notes): Conflict[] => read<Conflict>("conflict");
const openOf = (notes: Notes): Conflict[] =>
  openConflicts(conflictsOf(notes), notes.read<Question>("question"));
const rowsOf = ({ read }: Notes) => ({
  questions: read<Question>("question"),
  glossary: read<ReturnType<typeof buildTerm>>("glossaryTerm"),
});
const decisionOf = (notes: Notes, { id }: Question) =>
  notes.read<Question>("question").find((question) => question.id === id)?.decisionMarkdown;

let jobs = 0;
/** Starts one consistency job, as one click does. */
const runCheck = async ({ db }: Notes, repair?: FollowUp, changed: string[] = []) => {
  let usage: JobUsage | null = null;
  let followUp: FollowUp | undefined;
  const ask = createJobAsk({
    jobId: asId(`job-${++jobs}`),
    ideaId: IDEA_ID,
    ideaTitle: "Notes",
    owner: "test",
    secrets: [],
    kind: "consistency",
    signal: new AbortController().signal,
    setup: {
      credential: { provider: "custom", secret: "", baseUrl: null },
      model: "",
      language: "lt",
      capabilities: { vision: false, webSearch: false, structuredOutput: false },
    },
    route: {
      provider: null,
      models: { local: LOCAL_MODEL, cheap: "", main: "" },
      tier: "local",
      reasons: [],
      estimate: 0,
      language: "lt",
      ...(repair && { repair }),
    },
    pricing: NO_PRICING,
    onUsage: (current) => (usage = structuredClone(current)),
    onFollowUp: (next) => (followUp = next),
  });
  const result = await checkConsistency({ db, ideaId: IDEA_ID, ask }, changed).catch(
    (error: unknown) => error,
  );
  const { calls } = usage ?? { calls: [] };
  return { result, followUp, job: buildJob({ callsJson: JSON.stringify(calls) }) };
};

describe("a stale meta decision", () => {
  const worker = useFakeWorker();

  test("does not reach the model and makes no conflict", async () => {
    const notes = createNotes([meta, sync]);
    worker.answer = { conflicts: [], affectedLabels: [], confidence: 0.9 };
    expect((await runCheck(notes)).result).toBe(0);
    expect(worker.inputs[0]!.user).not.toContain(NOTHING_DECIDED);
    expect(openOf(notes)).toEqual([]);
    expect(decisionOf(notes, meta)).toBe(NOTHING_DECIDED);
  });

  test("hides a warning that an older check stored", () => {
    const { db, read } = createMemoryDb({ conflict: [], question: [meta, sync] });
    db.insert("conflict", {
      ideaId: IDEA_ID,
      status: "open",
      statementA: NOTHING_DECIDED,
      statementB: SYNC,
      sourceA: "question:meta",
      sourceB: "question:sync",
    });
    expect(openConflicts(read<Conflict>("conflict"), [meta, sync])).toEqual([]);
    expect(openConflicts(read<Conflict>("conflict"), [sync])).toHaveLength(1);
  });
});

describe("a dismissed conflict", () => {
  const worker = useFakeWorker();

  test("does not return after other decisions change, although the model reports it", async () => {
    const notes = createNotes([sync, privacy]);
    worker.answer = REAL_CONFLICT;
    await runCheck(notes);
    dismissConflict(notes.db, openOf(notes)[0]!.id);

    notes.db.insert("question", { ...buildQuestion(), title: "Kas moka?" });
    worker.answer = {
      ...REAL_CONFLICT,
      conflicts: [{ statementA: OFFLINE, labelA: "[q2]", statementB: `„${SYNC}“`, labelB: "Q1" }],
      affectedLabels: ["Q2"],
    };
    const { result } = await runCheck(notes, undefined, ["sync"]);

    expect(result).toBe(0);
    expect(worker.inputs).toHaveLength(2);
    expect(worker.inputs[1]!.user).toContain(
      `Already reviewed, not contradictions: Q1 vs Q2 ("${SYNC}" / "${OFFLINE}")`,
    );
    expect(openOf(notes)).toEqual([]);
    expect(conflictsOf(notes)).toHaveLength(1);
    expect(notes.read<Question>("question").some(({ needsReview }) => needsReview)).toBeFalse();
  });

  test("does not hide a new contradiction of the same two decisions", async () => {
    const notes = createNotes([sync, privacy]);
    worker.answer = REAL_CONFLICT;
    await runCheck(notes);
    dismissConflict(notes.db, openOf(notes)[0]!.id);

    const changed = "Serveris užrašus saugo amžinai.";
    notes.db.update("question", { id: sync.id, decisionMarkdown: changed });
    worker.answer = { ...REAL_CONFLICT, conflicts: [{ ...conflict, statementA: changed }] };
    await runCheck(notes);
    expect(openOf(notes)).toMatchObject([{ statementA: changed }]);
  });
});

describe("a resolved conflict", () => {
  const worker = useFakeWorker();
  const findConflict = async () => {
    const notes = createNotes([sync, privacy]);
    worker.answer = REAL_CONFLICT;
    await runCheck(notes);
    return { notes, found: openOf(notes)[0]! };
  };

  test("updates the losing decision at once, and the pair stays away", async () => {
    const { notes, found } = await findConflict();
    await chooseWinner(notes.db, { ...rowsOf(notes), conflict: found, winner: "B" });
    expect(decisionOf(notes, sync)).toBe(OFFLINE);
    expect(conflictsOf(notes)).toMatchObject([{ status: "resolved" }]);

    expect((await runCheck(notes)).result).toBe(0);
    expect(worker.inputs).toHaveLength(2);
    expect(openOf(notes)).toEqual([]);
  });

  test("an undo gives the old decision back", async () => {
    const { notes, found } = await findConflict();
    await chooseWinner(notes.db, { ...rowsOf(notes), conflict: found, winner: "B" });
    const { isTextRestored } = await undoResolution(
      notes.db,
      conflictsOf(notes)[0]!,
      rowsOf(notes),
    );
    expect(isTextRestored).toBeTrue();
    expect(decisionOf(notes, sync)).toBe(SYNC);
    expect(openOf(notes)).toHaveLength(1);
  });

  test("an undo never replaces a decision that the user changed later", async () => {
    const { notes, found } = await findConflict();
    await chooseWinner(notes.db, { ...rowsOf(notes), conflict: found, winner: "B" });
    notes.db.update("question", { id: sync.id, decisionMarkdown: "Naujas tekstas." });
    const { isTextRestored } = await undoResolution(
      notes.db,
      conflictsOf(notes)[0]!,
      rowsOf(notes),
    );
    expect(isTextRestored).toBeFalse();
    expect(decisionOf(notes, sync)).toBe("Naujas tekstas.");
    expect(openOf(notes)).toHaveLength(1);
  });

  test("counts as dismissed when no text changes", async () => {
    const { notes, found } = await findConflict();
    const withDescription = { ...found, sourceB: "description" };
    await chooseWinner(notes.db, { ...rowsOf(notes), conflict: withDescription, winner: "A" });
    expect(conflictsOf(notes)).toMatchObject([{ status: "dismissed", resolutionJson: null }]);
    expect(decisionOf(notes, sync)).toBe(SYNC);
  });

  test("an undo cancels the question that the resolution added", async () => {
    const { notes, found } = await findConflict();
    await turnIntoQuestion(notes.db, found);
    expect(notes.read("question")).toHaveLength(3);
    await undoResolution(notes.db, conflictsOf(notes)[0]!, rowsOf(notes));
    expect(notes.read<Question>("question").at(-1)?.status).toBe("cancelled");
  });
});

describe("identical input", () => {
  const worker = useFakeWorker();
  const SELF_CONFLICT = {
    conflicts: [{ ...conflict, statementB: SYNC }],
    affectedLabels: [],
    confidence: 0,
  };

  test("four checks call the model once, and the others are cache hits", async () => {
    const notes = createNotes([sync, privacy]);
    worker.answer = REAL_CONFLICT;
    const runs = [
      await runCheck(notes, undefined, ["sync"]),
      await runCheck(notes),
      await runCheck(notes),
      await runCheck(notes),
    ];
    expect(worker.inputs).toHaveLength(1);
    expect(runs.map(({ job }) => isFromCache(job))).toEqual([false, true, true, true]);
    expect(runs.map(({ result }) => result)).toEqual([1, 1, 1, 1]);
    expect(openOf(notes)).toHaveLength(1);
  });

  test("a self-conflict stops after one attempt, for its text and not for its confidence", async () => {
    const notes = createNotes([sync, privacy]);
    worker.answer = SELF_CONFLICT;
    const { result } = await runCheck(notes);
    expect(result).toBeInstanceOf(InvalidAiAnswerError);
    expect(String(result)).toContain("same text");
    expect(worker.inputs).toHaveLength(1);
    expect(openOf(notes)).toEqual([]);

    expect((await runCheck(notes)).result).toBeInstanceOf(RepeatedFailureError);
    expect(worker.inputs).toHaveLength(1);
  });

  test("a correction allows one more attempt, and no third one", async () => {
    const notes = createNotes([sync, privacy]);
    worker.answer = { ...REAL_CONFLICT, confidence: 0 };
    const first = await runCheck(notes);
    const second = await runCheck(notes, first.followUp);
    const third = await runCheck(notes, second.followUp);
    expect(second.result).toBeInstanceOf(InvalidAiAnswerError);
    expect(third.result).toBeInstanceOf(RepeatedFailureError);
    const [one, two] = worker.inputs.map(({ user }) => user);
    expect(worker.inputs).toHaveLength(2);
    expect(one).not.toBe(two);
  });

  test("a changed decision allows a new attempt", async () => {
    const notes = createNotes([sync, privacy]);
    worker.answer = SELF_CONFLICT;
    await runCheck(notes);
    notes.db.update("question", { id: sync.id, decisionMarkdown: "Sinchronizuoja Bluetooth." });
    worker.answer = { conflicts: [], affectedLabels: [], confidence: 0.9 };
    expect((await runCheck(notes)).result).toBe(0);
    expect(worker.inputs).toHaveLength(2);
  });
});
