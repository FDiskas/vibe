/** An OpenAI-compatible provider with scripted answers, so the flow test needs no key and no credits. */

/** Two quotes of the decisions that the flow accepts. */
export const PLANTED_CONFLICT = {
  statementA: "Tik nariai, 30 minučių",
  labelA: "Q2",
  statementB: "Rezervuoja tik registruoti nariai",
  labelB: "Q1",
};
export const QUESTION_TITLES = ["Kas gali rezervuoti laiką?", "Kiek laiko galioja rezervacija?"];
export const PRECISE_DESCRIPTION =
  "## Rezervacija\n\nRezervuoja tik registruoti nariai. Rezervacija galioja 30 minučių.\n\n| Būsena | Reikšmė |\n| --- | --- |\n| Laisva | Galima rezervuoti |";

export const FREE_MODEL = "maker/no-charge:free";

export interface FakeAi {
  readonly url: string;
  /** User messages by task name, to prove what each request contains. */
  readonly requests: Array<{
    readonly model: string;
    readonly system: string;
    readonly task: string;
    readonly user: string;
    readonly imageCount: number;
  }>;
  failNext(message: string): void;
  nextAnswer?: string | undefined;
  delayMs: number;
  plantConflict: boolean;
  stop(): Promise<void>;
}

interface ChatBody {
  readonly model: string;
  readonly stream?: boolean;
  /** Holds the answer schema for a model with structured output. Others get it in the prompt. */
  readonly response_format?: object;
  readonly messages: ReadonlyArray<{
    readonly role: string;
    readonly content: string | ReadonlyArray<{ readonly type: string; readonly text?: string }>;
  }>;
}

const TASK_MARKERS: Record<string, string> = {
  idea_discussion: "proposedDescription",
  image_description: "Describe the reference images",
  question_batch: "Ask up to ten distinct",
  next_question: "The recommended answer as a self-contained decision",
  question_reply: "cancelReason",
  consistency_check: "affectedLabels",
  wording_drift: "The code of the decision",
  precise_description: "The full new description",
  feasibility_analysis: "missingFromDescription",
  technology_recommendation: "another variant that is really different",
};

const textOf = (content: ChatBody["messages"][number]["content"]): string =>
  typeof content === "string" ? content : content.map(({ text }) => text ?? "").join("\n");

const HTTP_BAD_REQUEST = 400;

const toEvent = (delta: object, finish: string | null): string =>
  `data: ${JSON.stringify({ id: "1", object: "chat.completion.chunk", created: 1, model: "fake", choices: [{ index: 0, delta, finish_reason: finish }] })}\n\n`;

const toStream = (text: string): Response =>
  new Response(
    `${toEvent({ role: "assistant", content: text }, null)}${toEvent({}, "stop")}data: [DONE]\n\n`,
    {
      headers: { "content-type": "text/event-stream" },
    },
  );

/** The app calls the provider from the page, so the provider must allow other origins. */
const allowBrowser = (response: Response): Response => {
  response.headers.set("access-control-allow-origin", "*");
  return response;
};
const answerPreflight = (request: Request): Response => {
  const requested = request.headers.get("access-control-request-headers") ?? "";
  return allowBrowser(
    new Response(null, { headers: { "access-control-allow-headers": requested } }),
  );
};

const listModels = () =>
  Response.json({
    object: "list",
    data: [
      { id: "fake-model", object: "model" },
      { id: FREE_MODEL, object: "model" },
    ],
  });

export const startFakeAi = (port: number): FakeAi => {
  let failure: string | null = null;
  let askedQuestions = 0;

  const answer = (task: string): unknown => {
    switch (task) {
      case "image_description":
        return { notes: ["Blue calendar with time slots"] };
      case "idea_discussion":
        return {
          reply: "Idėja verta dėmesio. Panašių produktų netikrinau.",
          proposedDescription: null,
        };
      case "question_batch":
        return {
          questions: QUESTION_TITLES.slice(askedQuestions, ++askedQuestions).map((title) => ({
            title,
            body: "Tik nariai arba visi?",
          })),
        };
      case "next_question": {
        const title = QUESTION_TITLES[askedQuestions++];
        return {
          question: title
            ? {
                title,
                body: "- Tik nariai\n- Visi\n\nRekomenduoju narius.",
                suggestedDecision: `${title} Tik nariai, 30 minučių.`,
              }
            : null,
          glossary: title ? [{ term: "Narys", definition: "Registruotas naudotojas" }] : [],
        };
      }
      case "question_reply":
        return {
          reply: "Supratau.",
          suggestedDecision: "Rezervuoja tik registruoti nariai.",
          cancelReason: null,
        };
      case "consistency_check":
        return {
          conflicts: fake.plantConflict ? [PLANTED_CONFLICT] : [],
          affectedLabels: [],
        };
      case "wording_drift":
        return { differences: [] };
      case "precise_description":
        return { description: PRECISE_DESCRIPTION };
      case "feasibility_analysis":
        return {
          report: "Įgyvendinti galima.",
          blockers: [],
          missingFromDescription: [],
          correctedDescription: null,
          technology: { named: [], recommendation: [] },
        };
      case "technology_recommendation":
        return { named: [], recommendation: [] };
      default:
        return "OK";
    }
  };

  const complete = async (request: Request): Promise<Response> => {
    const body = (await request.json()) as ChatBody;
    const system = body.messages
      .filter(({ role }) => role !== "user")
      .map(({ content }) => textOf(content))
      .join("\n");
    const users = body.messages.filter(({ role }) => role === "user");
    const instructions = system + JSON.stringify(body.response_format ?? {});
    const task =
      Object.entries(TASK_MARKERS).find(([, marker]) => instructions.includes(marker))?.[0] ??
      "plain";
    fake.requests.push({
      model: body.model,
      system,
      task,
      user: users.map(({ content }) => textOf(content)).join("\n"),
      imageCount: users
        .flatMap(({ content }) => (typeof content === "string" ? [] : content))
        .filter(({ type }) => type === "image_url").length,
    });
    await Bun.sleep(fake.delayMs);
    if (failure) {
      const message = failure;
      failure = null;
      return Response.json(
        { error: { message, type: "invalid_request_error" } },
        { status: HTTP_BAD_REQUEST },
      );
    }
    const result = fake.nextAnswer ?? answer(task);
    fake.nextAnswer = undefined;
    const text = typeof result === "string" ? result : JSON.stringify(result);
    if (body.stream) return toStream(text);
    return Response.json({
      id: "1",
      object: "chat.completion",
      created: 1,
      model: body.model,
      usage: {
        prompt_tokens: 1200,
        completion_tokens: 320,
        prompt_tokens_details: { cached_tokens: 512 },
        completion_tokens_details: { reasoning_tokens: 40 },
      },
      choices: [
        {
          index: 0,
          message: { role: "assistant", content: text },
          finish_reason: "stop",
        },
      ],
    });
  };

  const server = Bun.serve({
    port,
    routes: {
      "/v1/models": { GET: () => allowBrowser(listModels()), OPTIONS: answerPreflight },
      "/v1/chat/completions": {
        POST: async (request) => allowBrowser(await complete(request)),
        OPTIONS: answerPreflight,
      },
    },
  });
  const fake: FakeAi = {
    url: `http://localhost:${server.port}/v1`,
    requests: [],
    delayMs: 300,
    plantConflict: false,
    failNext: (message) => {
      failure = message;
    },
    stop: () => server.stop(true),
  };
  return fake;
};
