/** Replays the log of the idea "Notes": check, resolve, describe, check again. */
import { describe, expect, test } from "bun:test";
import { isFromCache } from "@/features/costs/ledger";
import { answerQuestion } from "@/features/consistency/answer-question";
import {
  CHECK_RULES,
  checkRecordOf,
  type ContradictionsRecord,
} from "@/features/consistency/check-record";
import { checkConsistency } from "@/features/consistency/consistency-job";
import { dismissConflict } from "@/features/consistency/conflict-store";
import { chooseWinner, turnIntoQuestion } from "@/features/consistency/resolve-conflict";
import { undoResolution } from "@/features/consistency/undo-resolution";
import { buildDecisionSet, decisionSetVersion } from "@/features/consistency/decision-set";
import { descriptionStateOf } from "@/features/proposals/description-state";
import { preparePreciseDescription } from "@/features/proposals/precise-description-job";
import { acceptProposal, pendingProposal } from "@/features/proposals/proposal-store";
import { checkWordingDrift } from "@/features/wording-drift/drift-job";
import { DRIFT_NEEDS_CONFIRMED, latestDrift } from "@/features/wording-drift/latest-drift";
import type { Idea } from "@/db/rows";
import { asId, buildConflict, buildJob, buildQuestion } from "./builders";
import { useFakeWorker, type FakeWorker } from "./fake-worker";
import {
  conflict,
  conflictsOf,
  createNotes,
  decisionOf,
  IDEA_ID,
  jobsOf,
  NO_CONFLICT,
  OFFLINE,
  openOf,
  privacy,
  proposalsOf,
  questionsOf,
  REAL_CONFLICT,
  rowsOf,
  runCheck,
  runJob,
  SYNC,
  sync,
  type Notes,
} from "./notes-idea";

const ideaOf = (notes: Notes): Idea => notes.read<Idea>("idea")[0]!;
const stateOf = (notes: Notes) =>
  descriptionStateOf({
    questions: questionsOf(notes),
    proposals: proposalsOf(notes),
    conflicts: conflictsOf(notes),
  });

/**
 * Prepares the precise description and confirms it. Returns what the model reads. The job needs
 * more room than a local model has, so the test answers it.
 */
const describeNotes = async (notes: Notes, text: string): Promise<string> => {
  let context = "";
  await runJob(
    notes,
    (job) =>
      preparePreciseDescription({
        ...job,
        ask: async (task) => {
          context = task.context;
          return task.schema.parse({ description: text }) as never;
        },
      }),
    { kind: "precise-description" },
  );
  const proposal = pendingProposal(proposalsOf(notes), "precise")!;
  acceptProposal(notes.db, ideaOf(notes), { proposal, bodyMarkdown: text });
  return context;
};

const checkResolved = async (worker: FakeWorker) => {
  const notes = createNotes([sync, privacy]);
  worker.answer = REAL_CONFLICT;
  await runCheck(notes);
  const [found] = openOf(notes);
  await chooseWinner(notes.db, { ...rowsOf(notes), conflict: found!, winner: "B" });
  return notes;
};

describe("the logged sequence", () => {
  const worker = useFakeWorker();

  test("ends without a new conflict, and the second check repeats the first", async () => {
    const notes = await checkResolved(worker);
    worker.answer = NO_CONFLICT;
    expect((await runCheck(notes)).found).toBe(0);
    await describeNotes(notes, `## Užrašai\n\n${OFFLINE}`);
    const sent = worker.inputs.length;

    // The model would cite the description now, as the log shows. It does not get the chance.
    worker.answer = { ...REAL_CONFLICT, conflicts: [{ ...conflict, labelA: "D" }] };
    const { found, job } = await runCheck(notes);
    expect(found).toBe(0);
    expect(worker.inputs).toHaveLength(sent);
    expect(isFromCache(job)).toBeTrue();
    expect(openOf(notes)).toEqual([]);
    expect(stateOf(notes)).toBe("confirmed");
  });

  test("stays without conflicts when the description rewords what was resolved", async () => {
    const notes = await checkResolved(worker);
    worker.answer = NO_CONFLICT;
    await runCheck(notes);
    await describeNotes(notes, "Pastabos lieka tik telefone.");
    await describeNotes(notes, "Serveris užrašų sinchronizavimui nenaudojamas.");
    const { version } = buildDecisionSet(questionsOf(notes));
    const records = jobsOf(notes).map(checkRecordOf);
    expect((await runCheck(notes)).found).toBe(0);
    expect(records.at(1)).toMatchObject({ version, rules: CHECK_RULES });
  });

  test("the raw input holds only decision texts and labels", async () => {
    const notes = createNotes([sync, privacy]);
    worker.answer = REAL_CONFLICT;
    await runCheck(notes);
    await turnIntoQuestion(notes.db, openOf(notes)[0]!);
    const resolution = questionsOf(notes).at(-1)!;
    expect(resolution.bodyMarkdown).toContain(SYNC);
    await answerQuestion(notes.db, resolution, { markdown: OFFLINE, source: "manual" });
    worker.answer = NO_CONFLICT;
    await runCheck(notes);
    expect(worker.inputs[0]!.user).toBe(`[Q1] ${SYNC}\n\n[Q2] ${OFFLINE}`);
    // The replaced statement is gone, so the settled pair has no quotes.
    expect(worker.inputs[1]!.user).toBe(
      `[Q1] ${OFFLINE}\n\n[Q2] ${OFFLINE}\n\nSettled pairs: Q1 vs Q2`,
    );
  });

  test("the description prompt leaves out the sentence that a resolution replaced", async () => {
    const notes = await checkResolved(worker);
    const stored = `Paprasti užrašai. Užrašai yra sinchronizuojami naudojant serverį.`;
    notes.db.update("idea", { id: IDEA_ID, descriptionMarkdown: stored });
    const sent = await describeNotes(notes, OFFLINE);
    expect(sent).toContain("Paprasti užrašai.");
    expect(sent).not.toContain("sinchronizuojami naudojant");
  });
});

describe("a settled pair in other words", () => {
  const worker = useFakeWorker();
  const REWORDED = "Užrašai yra sinchronizuojami naudojant serverį.";
  const reported = {
    ...REAL_CONFLICT,
    conflicts: [{ ...conflict, statementA: REWORDED }],
  };

  test("is dropped and counted in the job log", async () => {
    const notes = createNotes([sync, privacy]);
    worker.answer = REAL_CONFLICT;
    await runCheck(notes);
    dismissConflict(notes.db, openOf(notes)[0]!.id);
    notes.db.update("question", { id: sync.id, decisionMarkdown: REWORDED });
    worker.answer = reported;
    const { found, job } = await runCheck(notes);
    expect(found).toBe(0);
    expect(checkRecordOf(job)).toMatchObject({ excluded: 1 });
    expect(conflictsOf(notes)).toHaveLength(1);
  });

  test("holds for a rejected conflict that an older version stored about the description", async () => {
    const old = buildConflict({
      ideaId: IDEA_ID,
      statementA: SYNC,
      statementB: OFFLINE,
      sourceA: "description",
      sourceB: "question:privacy",
      status: "dismissed",
    });
    const notes = createNotes([sync, privacy], [old]);
    worker.answer = REAL_CONFLICT;
    expect((await runCheck(notes)).found).toBe(0);
    expect(conflictsOf(notes)).toEqual([old]);
  });

  test("a resolution of two decisions does not hide the same claim in a third one", async () => {
    const third = buildQuestion({ id: asId("third"), title: "Kas dar?", decisionMarkdown: SYNC });
    const notes = createNotes([sync, privacy, third]);
    worker.answer = {
      ...REAL_CONFLICT,
      conflicts: [conflict, { ...conflict, labelA: "Q3" }],
    };
    expect((await runCheck(notes)).found).toBe(2);
    await chooseWinner(notes.db, {
      ...rowsOf(notes),
      conflict: openOf(notes).find(({ sourceA }) => sourceA === "question:sync")!,
      winner: "B",
    });
    worker.answer = { ...REAL_CONFLICT, conflicts: [{ ...conflict, labelA: "Q3" }] };
    expect((await runCheck(notes)).found).toBe(1);
    expect(openOf(notes)).toMatchObject([{ sourceA: "question:third" }]);
  });
});

describe("an answered resolution question", () => {
  const worker = useFakeWorker();
  const askWhichIsTrue = async () => {
    const notes = createNotes([sync, privacy]);
    worker.answer = REAL_CONFLICT;
    await runCheck(notes);
    await turnIntoQuestion(notes.db, openOf(notes)[0]!);
    const answer = (markdown: string) =>
      answerQuestion(notes.db, questionsOf(notes).at(-1)!, { markdown, source: "manual" });
    return { notes, answer };
  };

  test("changes the losing decision and adds none", async () => {
    const { notes, answer } = await askWhichIsTrue();
    await answer(OFFLINE);
    expect(decisionOf(notes, sync)).toBe(OFFLINE);
    expect(decisionOf(notes, privacy)).toBe(OFFLINE);
    expect(buildDecisionSet(questionsOf(notes)).sources.size).toBe(2);
  });

  test("a third answer replaces both, and a later answer replaces the earlier one", async () => {
    const { notes, answer } = await askWhichIsTrue();
    await answer("Naudotojas pasirenka sinchronizavimą.");
    expect(decisionOf(notes, privacy)).toBe("Naudotojas pasirenka sinchronizavimą.");
    await answer(SYNC);
    expect([decisionOf(notes, sync), decisionOf(notes, privacy)]).toEqual([SYNC, SYNC]);
  });

  test("an undo gives both decisions back", async () => {
    const { notes, answer } = await askWhichIsTrue();
    await answer("Naudotojas pasirenka sinchronizavimą.");
    const { isTextRestored } = await undoResolution(
      notes.db,
      conflictsOf(notes)[0]!,
      rowsOf(notes),
    );
    expect(isTextRestored).toBeTrue();
    expect([decisionOf(notes, sync), decisionOf(notes, privacy)]).toEqual([SYNC, OFFLINE]);
    expect(questionsOf(notes).at(-1)?.status).toBe("cancelled");
    expect(openOf(notes)).toHaveLength(1);
  });
});

test("choosing a statement keeps the other sentences of the losing decision", async () => {
  const long = { ...sync, decisionMarkdown: `Užrašus rašo vienas žmogus. ${SYNC}` };
  const row = buildConflict({
    ideaId: IDEA_ID,
    statementA: SYNC,
    statementB: OFFLINE,
    sourceA: "question:sync",
    sourceB: "question:privacy",
  });
  const notes = createNotes([long, privacy], [row]);
  await chooseWinner(notes.db, { ...rowsOf(notes), conflict: row, winner: "B" });
  expect(decisionOf(notes, sync)).toBe(`Užrašus rašo vienas žmogus. ${OFFLINE}`);
});

describe("equal decisions", () => {
  const worker = useFakeWorker();

  test("give a contradiction back after the decisions change and change back", async () => {
    const notes = createNotes([sync, privacy]);
    worker.answer = REAL_CONFLICT;
    await runCheck(notes);
    notes.db.update("question", { id: sync.id, decisionMarkdown: "Sinchronizavimo nėra." });
    worker.answer = NO_CONFLICT;
    await runCheck(notes);
    expect(conflictsOf(notes)).toEqual([]);
    notes.db.update("question", { id: sync.id, decisionMarkdown: SYNC });
    expect((await runCheck(notes)).found).toBe(1);
    expect(worker.inputs).toHaveLength(2);
    expect(openOf(notes)).toHaveLength(1);
  });

  test("with another result are a defect in the log, and the first result stays", async () => {
    const notes = createNotes([sync, privacy]);
    const earlier: ContradictionsRecord = {
      check: "contradictions",
      rules: CHECK_RULES,
      version: decisionSetVersion([sync, privacy]),
      findings: [],
      excluded: 0,
      toVerify: 0,
      isRepeated: false,
      isUnstable: false,
    };
    worker.answer = REAL_CONFLICT;
    const { found, job } = await runJob(notes, (context) => {
      const ask: typeof context.ask = async (task) => {
        const answer = await context.ask(task);
        // Another device finishes its check while this one waits for the model.
        const { id: _, ...row } = buildJob({
          status: "done",
          resultJson: JSON.stringify(earlier),
        });
        notes.db.insert("jobLog", row);
        return answer;
      };
      return checkConsistency({ ...context, ask }, []);
    });
    expect(found).toBe(0);
    expect(checkRecordOf(job)).toEqual({ ...earlier, isUnstable: true });
    expect(conflictsOf(notes)).toEqual([]);
  });
});

describe("what counts as a contradiction", () => {
  const worker = useFakeWorker();

  test("the prompt tells complementary statements from opposed ones, with an example", async () => {
    worker.answer = NO_CONFLICT;
    await runCheck(createNotes([sync, privacy]));
    const { system } = worker.inputs[0]!;
    expect(system).toContain("complement each other and are not a contradiction");
    expect(system).toContain("Not a contradiction:");
  });

  test("an unsure finding is a question that blocks nothing, a sure one is open", async () => {
    const unsure = createNotes([sync, privacy]);
    worker.answer = { ...REAL_CONFLICT, conflicts: [{ ...conflict, confidence: 0.4 }] };
    const { found, job } = await runCheck(unsure);
    expect(found).toBe(0);
    expect(checkRecordOf(job)).toMatchObject({ toVerify: 1 });
    expect(conflictsOf(unsure)).toMatchObject([{ status: "open", isUncertain: 1 }]);
    expect(openOf(unsure)).toEqual([]);
    expect(stateOf(unsure)).toBe("unprepared");
  });
});

describe("the state of the description", () => {
  const worker = useFakeWorker();

  test("is one of its kinds, and a contradiction of the decisions wins", async () => {
    const notes = createNotes([sync, privacy]);
    expect(stateOf(notes)).toBe("unprepared");
    await describeNotes(notes, OFFLINE);
    expect(stateOf(notes)).toBe("confirmed");
    worker.answer = REAL_CONFLICT;
    await runCheck(notes);
    expect(stateOf(notes)).toBe("conflicting");
    await chooseWinner(notes.db, { ...rowsOf(notes), conflict: openOf(notes)[0]!, winner: "B" });
    expect(stateOf(notes)).toBe("outdated");
  });
});

describe("the check of the wording", () => {
  const worker = useFakeWorker();
  const drift = { label: "Q2", description: "Užrašai lieka namuose.", note: "Kita vieta." };

  test("reports differences on the decisions of the generation, and no contradiction", async () => {
    const notes = createNotes([sync, privacy]);
    await describeNotes(notes, "Užrašai lieka namuose.");
    worker.answer = { differences: [drift], confidence: 0.9 };
    const { found, job } = await runJob(notes, checkWordingDrift, { kind: "wording-drift" });
    expect(found).toBe(1);
    expect(checkRecordOf(job)).toMatchObject({ version: decisionSetVersion(questionsOf(notes)) });
    expect(conflictsOf(notes)).toEqual([]);
    const rows = { idea: ideaOf(notes), questions: questionsOf(notes), jobs: jobsOf(notes) };
    expect(latestDrift(rows)).toMatchObject([{ decision: OFFLINE, note: "Kita vieta." }]);
    expect(latestDrift({ ...rows, questions: [privacy] })).toEqual([]);
  });

  test("refuses other decisions than those of the description", async () => {
    const notes = createNotes([sync, privacy]);
    await describeNotes(notes, OFFLINE);
    notes.db.update("question", { id: sync.id, decisionMarkdown: OFFLINE });
    const sent = worker.inputs.length;
    const { error } = await runJob(notes, checkWordingDrift, { kind: "wording-drift" });
    expect(String(error)).toContain(DRIFT_NEEDS_CONFIRMED);
    expect(worker.inputs).toHaveLength(sent);
  });
});
