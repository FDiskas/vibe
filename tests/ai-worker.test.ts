import { describe, expect, test } from "bun:test";
import {
  createAiWorker,
  type AiRun,
  type AskProvider,
  type RunRecord,
  type RunRecordStore,
} from "@/features/ai/background/ai-worker";
import { JobCancelledError, JobInterruptedError, toJobFailure } from "@/features/jobs/job-errors";

const SECRET = "secret-key-123";

const buildRun = (changes: Partial<AiRun> = {}): AiRun => ({
  jobId: "job",
  requestKey: "first",
  request: {
    credential: { provider: "custom", secret: SECRET, baseUrl: null },
    model: "model",
    capabilities: { webSearch: false, structuredOutput: false, vision: false },
    system: "system",
    user: "user",
    images: [],
    webSearch: false,
    maxTokens: 512,
    thinkingBudget: 0,
    output: null,
  },
  ...changes,
});

const createStore = () => {
  const saved = new Map<string, RunRecord>();
  const store: RunRecordStore = {
    read: async (jobId) => saved.get(jobId) ?? null,
    write: async (jobId, record) => void saved.set(jobId, record),
    remove: async (jobId) => void saved.delete(jobId),
  };
  return { saved, store };
};

const createAsk = (answer: () => Promise<string>) => {
  const signals: AbortSignal[] = [];
  const ask: AskProvider = (_, signal) => {
    signals.push(signal);
    return answer();
  };
  return { ask, signals };
};

const never = () => new Promise<string>(() => undefined);
const fail = () => Promise.reject(new Error("Quota exceeded"));
const untilSent = () => Bun.sleep(1);

describe("a request of a job that runs again", () => {
  test("joins the request that is still alive", async () => {
    const { ask, signals } = createAsk(async () => "answer");
    const worker = createAiWorker(ask, createStore().store);
    const outcomes = await Promise.all([worker.run(buildRun()), worker.run(buildRun())]);
    expect(outcomes.map(({ kind }) => kind)).toEqual(["answer", "answer"]);
    expect(signals).toHaveLength(1);
  });

  test("gets the stored answer from a new worker", async () => {
    const { store } = createStore();
    await createAiWorker(createAsk(async () => "answer").ask, store).run(buildRun());
    const second = createAsk(never);
    const outcome = await createAiWorker(second.ask, store).run(buildRun());
    expect(outcome).toMatchObject({ kind: "answer", text: "answer" });
    expect(second.signals).toHaveLength(0);
  });

  test("gets the stored original error", async () => {
    const { store } = createStore();
    await createAiWorker(createAsk(fail).ask, store).run(buildRun());
    const outcome = await createAiWorker(createAsk(never).ask, store).run(buildRun());
    expect(outcome).toMatchObject({ kind: "error", message: "Quota exceeded" });
  });

  test("is lost, not sent again, when its worker died", async () => {
    const { store } = createStore();
    void createAiWorker(createAsk(never).ask, store).run(buildRun());
    await untilSent();
    const second = createAsk(never);
    expect(await createAiWorker(second.ask, store).run(buildRun())).toEqual({ kind: "lost" });
    expect(second.signals).toHaveLength(0);
  });
});

test("a changed request replaces the live one", async () => {
  const { ask, signals } = createAsk(never);
  const worker = createAiWorker(ask, createStore().store);
  void worker.run(buildRun());
  await untilSent();
  void worker.run(buildRun({ requestKey: "second" }));
  await untilSent();
  expect(signals.map(({ aborted }) => aborted)).toEqual([true, false]);
});

describe("forget", () => {
  test("stops the request and removes the record", async () => {
    const { store, saved } = createStore();
    const { ask, signals } = createAsk(never);
    const worker = createAiWorker(ask, store);
    void worker.run(buildRun());
    await untilSent();
    await worker.forget("job");
    expect([signals[0]?.aborted, worker.isLive("job"), saved.size]).toEqual([true, false, 0]);
  });

  test("tells the tab that waits, also when the provider library does not react", async () => {
    const worker = createAiWorker(createAsk(never).ask, createStore().store);
    const outcome = worker.run(buildRun());
    await untilSent();
    await worker.forget("job");
    expect(await outcome).toEqual({ kind: "cancelled" });
  });

  test("right after the start prevents the request", async () => {
    const { store, saved } = createStore();
    const { ask, signals } = createAsk(never);
    const worker = createAiWorker(ask, store);
    void worker.run(buildRun());
    await worker.forget("job");
    await untilSent();
    expect([signals.length, saved.size]).toEqual([0, 0]);
  });
});

test("a record never holds the key", async () => {
  const { store, saved } = createStore();
  await createAiWorker(createAsk(async () => "answer").ask, store).run(buildRun());
  expect(JSON.stringify([...saved])).not.toContain(SECRET);
});

describe("toJobFailure", () => {
  test.each([
    [new JobCancelledError(), "cancelled"],
    [new JobInterruptedError(), "stuck"],
    [new Error("Quota exceeded"), "failed"],
  ])("%s", (error, status) => {
    expect(toJobFailure(error, SECRET).status).toBe(status as never);
  });
  test("keeps the original message without the key", () => {
    const { errorMessage } = toJobFailure(new Error(`Quota exceeded for ${SECRET}`), SECRET);
    expect(errorMessage).toStartWith("Quota exceeded for");
    expect(errorMessage).not.toContain(SECRET);
  });
});
