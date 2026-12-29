import { hashText } from "@/lib/hash";
import type { CompletionRequest } from "./ai-request";

const STORE = "ai-results-v1";
/** The first attempt, and one more with a correction. */
const MAX_LOCAL_ATTEMPTS = 2;

/** A local model answers the same input in the same way, so another run cannot help. */
export class RepeatedFailureError extends Error {
  override readonly name = "RepeatedFailureError";
  constructor(problem: string) {
    super(
      `Šis modelis su ta pačia įvestimi jau pateikė netinkamą atsakymą, todėl dar kartą nekviestas. ${problem}`,
    );
  }
}

interface AnswerInput {
  readonly ideaId: string;
  readonly request: Pick<
    CompletionRequest,
    "model" | "capabilities" | "system" | "images" | "webSearch" | "output"
  >;
  /** The input that decides the answer, without hints and corrections. */
  readonly input: string;
  readonly sentences: readonly string[] | undefined;
  /** The provider and its address, or null for a model on this device. */
  readonly source: readonly (string | null)[] | null;
}

const normalizeInput = (text: string): string => text.normalize("NFC").replace(/\s+/g, " ").trim();

/** Equal keys mean that the same model would get the same input again. */
export const answerKeyOf = ({
  ideaId,
  request,
  input,
  sentences,
  source,
}: AnswerInput): Promise<string> => {
  const { model, capabilities, system, images, webSearch, output } = request;
  return hashText(
    JSON.stringify({
      ideaId,
      model,
      capabilities,
      system: normalizeInput(system),
      input: normalizeInput(input),
      images: images.map(({ sha256 }) => sha256),
      sentences,
      webSearch,
      output,
      source,
    }),
  );
};

interface FailedAttempts {
  readonly inputs: ReadonlyArray<string>;
  readonly problem: string;
}

/** What this device knows about earlier runs with the same input. */
export const openAnswers = async (key: string) => {
  const cache = await caches.open(STORE);
  const answerPath = `/result/${key}`;
  const failurePath = `/failure/${key}`;

  const readFailures = async (): Promise<FailedAttempts> =>
    (await (await cache.match(failurePath))?.json()) ?? { inputs: [], problem: "" };

  return {
    find: () => cache.match(answerPath),
    save: (text: string, jobId: string): Promise<void> =>
      cache.put(answerPath, new Response(text, { headers: { job: jobId } })).catch(() => undefined),
    /** Throws when this exact text failed before, or when the corrected attempt is used up. */
    refuseRepeatedFailure: async (sentText: string): Promise<void> => {
      const { inputs, problem } = await readFailures();
      if (inputs.length >= MAX_LOCAL_ATTEMPTS || inputs.includes(await hashText(sentText)))
        throw new RepeatedFailureError(problem);
    },
    saveFailure: async (sentText: string, problem: string): Promise<void> => {
      const { inputs } = await readFailures();
      const failures: FailedAttempts = {
        inputs: [...inputs, await hashText(sentText)],
        problem,
      };
      await cache.put(failurePath, Response.json(failures)).catch(() => undefined);
    },
  };
};
