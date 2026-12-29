/** Serves the recorded catalog and offers, and answers chats with the scripted provider. */
import type { BrowserContext } from "playwright";
import recordedOffers from "../fixtures/openrouter-endpoints-qwen4.json";
import recordedCatalog from "../fixtures/openrouter-models.json";
import type { FakeAi } from "./fake-ai";

const API = "https://openrouter.ai/api/v1";
const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "*" };

export const QWEN = "qwen/qwen4-35b-a3b";
export const ENDPOINT = "DeepInfra";

export interface FakeOpenRouter {
  /** False cuts the connection to OpenRouter only. The app itself still loads. */
  isReachable: boolean;
  /** The charge that the next answers report. */
  cost: number;
  /** Multiplies every price of the catalog and of the offers. */
  priceFactor: number;
  catalogRequests: number;
}

const multiply = (pricing: object, factor: number): object =>
  Object.fromEntries(
    Object.entries(pricing).map(([name, price]) => [
      name,
      typeof price === "string" ? String(Number(price) * factor) : price,
    ]),
  );

const withFactor = <Entry extends { readonly pricing: object }>(
  entries: ReadonlyArray<Entry>,
  factor: number,
) => entries.map((entry) => ({ ...entry, pricing: multiply(entry.pricing, factor) }));

const offersOf = (modelId: string, factor: number) => {
  if (modelId === QWEN) return withFactor(recordedOffers.data.endpoints, factor);
  const model = recordedCatalog.data.find(({ id }) => id === modelId);
  return model ? withFactor([{ pricing: model.pricing }], factor) : [];
};

export const installFakeOpenRouter = async (
  context: BrowserContext,
  ai: FakeAi,
): Promise<FakeOpenRouter> => {
  const fake: FakeOpenRouter = { isReachable: true, cost: 0, priceFactor: 1, catalogRequests: 0 };
  await context.route(`${API}/**`, async (route) => {
    if (!fake.isReachable) return route.abort("internetdisconnected");
    const request = route.request();
    if (request.method() === "OPTIONS") return route.fulfill({ status: 204, headers: CORS });
    const path = decodeURIComponent(request.url().slice(API.length));
    if (path === "/models") {
      fake.catalogRequests += 1;
      const data = withFactor(recordedCatalog.data, fake.priceFactor);
      return route.fulfill({ headers: CORS, json: { data } });
    }
    const modelId = /^\/models\/(.+)\/endpoints$/.exec(path)?.[1];
    if (modelId) {
      const endpoints = offersOf(modelId, fake.priceFactor);
      return route.fulfill({ headers: CORS, json: { data: { endpoints } } });
    }
    const answer = await fetch(`${ai.url}/chat/completions`, {
      method: "POST",
      body: request.postData(),
    });
    const body = (await answer.json()) as { usage: object };
    const usage = { ...body.usage, cost: fake.cost };
    return route.fulfill({ headers: CORS, json: { ...body, provider: ENDPOINT, usage } });
  });
  return fake;
};
