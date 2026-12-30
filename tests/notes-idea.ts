/** The idea "Notes" from the debug logs, and one press of "Tikrinti prieštaravimus" on it. */
import type { Conflict, JobLog, Proposal, Question } from "@/db/rows";
import { checkConsistency } from "@/features/consistency/consistency-job";
import { openConflicts } from "@/features/consistency/open-conflicts";
import { createJobAsk, type JobUsage } from "@/features/jobs/job-ai";
import type { JobContext, JobHandler, JobResult } from "@/features/jobs/job-runner";
import type { FollowUp } from "@/features/routing/route";
import type { JobKind } from "@/shared/statuses";
import { asId, buildIdea, buildJob, buildQuestion, buildTerm, NO_PRICING } from "./builders";
import { createMemoryDb } from "./memory-db";

const LOCAL_MODEL = "onnx-community/Qwen3.5-4B-ONNX-OPT";
export const IDEA_ID = buildIdea().id;

export const SYNC = "Užrašai sinchronizuojami per serverį.";
export const OFFLINE = "Užrašai niekada nepalieka įrenginio.";

export const sync = buildQuestion({
  id: asId("sync"),
  title: "Kaip sinchronizuoti?",
  decisionMarkdown: SYNC,
});
export const privacy = buildQuestion({
  id: asId("privacy"),
  title: "Kur saugomi užrašai?",
  decisionMarkdown: OFFLINE,
});
export const conflict = { statementA: SYNC, labelA: "Q1", statementB: OFFLINE, labelB: "Q2" };
export const REAL_CONFLICT = { conflicts: [conflict], affectedLabels: [], confidence: 0.9 };
export const NO_CONFLICT = { conflicts: [], affectedLabels: [], confidence: 0.9 };

export const createNotes = (
  questions: ReadonlyArray<Question>,
  conflicts: ReadonlyArray<Conflict> = [],
) =>
  createMemoryDb({
    idea: [buildIdea({ title: "Notes", descriptionMarkdown: "Paprasti užrašai." })],
    question: questions,
    glossaryTerm: [buildTerm()],
    conflict: conflicts,
    jobLog: [],
    proposal: [],
  });
export type Notes = ReturnType<typeof createNotes>;

export const conflictsOf = ({ read }: Notes): Conflict[] => read<Conflict>("conflict");
export const questionsOf = ({ read }: Notes): Question[] => read<Question>("question");
export const proposalsOf = ({ read }: Notes): Proposal[] => read<Proposal>("proposal");
export const jobsOf = ({ read }: Notes): JobLog[] => read<JobLog>("jobLog");
export const openOf = (notes: Notes): Conflict[] =>
  openConflicts(conflictsOf(notes), questionsOf(notes));
export const rowsOf = (notes: Notes) => ({
  questions: questionsOf(notes),
  glossary: notes.read<ReturnType<typeof buildTerm>>("glossaryTerm"),
});
export const decisionOf = (notes: Notes, { id }: Pick<Question, "id">) =>
  questionsOf(notes).find((question) => question.id === id)?.decisionMarkdown;

let jobs = 0;

interface RunOptions {
  readonly kind?: JobKind;
  readonly repair?: FollowUp | undefined;
}

/** Runs a handler with the local model, and logs it as the app does. */
export const runJob = async (
  { db }: Notes,
  handler: (context: JobContext) => ReturnType<JobHandler>,
  { kind = "consistency", repair }: RunOptions = {},
) => {
  let usage: JobUsage | null = null;
  let followUp: FollowUp | undefined;
  const number = ++jobs;
  const setup = {
    credential: { provider: "custom", secret: "", baseUrl: null },
    model: "",
    language: "lt",
    capabilities: { vision: false, webSearch: false, structuredOutput: false },
  } as const;
  const ask = createJobAsk({
    jobId: asId(`job-${number}`),
    ideaId: IDEA_ID,
    ideaTitle: "Notes",
    owner: "test",
    secrets: [],
    kind,
    signal: new AbortController().signal,
    setup,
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
  let error: unknown = null;
  let result: JobResult | null = null;
  try {
    result = (await handler({ db, setup, ask, kind, ideaId: IDEA_ID, targetId: null })) ?? null;
  } catch (thrown) {
    error = thrown;
  }
  const { calls } = usage ?? { calls: [] };
  const { id: _, ...job } = buildJob({
    jobKind: kind,
    status: error ? "failed" : "done",
    queuedAt: new Date(Date.UTC(2026, 0, 2, 0, 0, number)).toISOString(),
    callsJson: JSON.stringify(calls),
    resultJson: result?.record ? JSON.stringify(result.record) : null,
  });
  db.insert("jobLog", job);
  return { error, result, found: result?.found, followUp, job: job as unknown as JobLog };
};

/** Starts one consistency job, as one click does. */
export const runCheck = (notes: Notes, repair?: FollowUp, changed: string[] = []) =>
  runJob(notes, (context) => checkConsistency(context, changed), { repair });
