/** Answers the requests of the app from a list, and keeps what the app sent. */
export interface Post {
  readonly url: string;
  readonly body: Record<string, unknown>;
}

export const createMemoryCaches = () => {
  const files = new Map<string, Response>();
  const cache = {
    match: async (key: string) => files.get(key)?.clone(),
    put: async (key: string, response: Response) => void files.set(key, response),
  };
  return { ...cache, open: async () => cache };
};

/** The last reply repeats. A Response goes out as it is, for example with an error status. */
export const withFakeProvider = async <Result>(
  replies: ReadonlyArray<object>,
  run: () => Promise<Result>,
): Promise<{ readonly posts: Post[]; readonly result: PromiseSettledResult<Result> }> => {
  const posts: Post[] = [];
  const originalFetch = globalThis.fetch;
  const originalCaches = Object.getOwnPropertyDescriptor(globalThis, "caches");
  Object.defineProperty(globalThis, "caches", { configurable: true, value: createMemoryCaches() });
  globalThis.fetch = Object.assign(async (url: unknown, init?: RequestInit) => {
    posts.push({ url: String(url), body: JSON.parse(String(init?.body)) });
    const reply = replies[posts.length - 1] ?? replies.at(-1);
    return reply instanceof Response ? reply.clone() : Response.json(reply);
  }, originalFetch);
  try {
    const [result] = await Promise.allSettled([run()]);
    return { posts, result: result! };
  } finally {
    globalThis.fetch = originalFetch;
    if (originalCaches) Object.defineProperty(globalThis, "caches", originalCaches);
    else Reflect.deleteProperty(globalThis, "caches");
  }
};
