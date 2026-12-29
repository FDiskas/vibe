import { describe, expect, test } from "bun:test";
import { cheapDefault } from "@/features/routing/policy";
import { parseCatalog, type CatalogModel } from "@/features/openrouter/catalog";
import { groupCatalog, limitGroups, recentModelIds } from "@/features/openrouter/catalog-groups";
import { parseOffers } from "@/features/openrouter/offers";
import {
  describeContext,
  describeDollarPrices,
  describeEuroPrices,
  describeLimits,
} from "@/features/openrouter/price-text";
import { PROVIDERS } from "@/shared/providers";
import { buildJob } from "./builders";
import recordedOffers from "./fixtures/openrouter-endpoints-qwen4.json";
import recordedCatalog from "./fixtures/openrouter-models.json";

const QWEN = "qwen/qwen4-35b-a3b";
const catalog = parseCatalog(recordedCatalog);
const find = (id: string): CatalogModel => catalog.find((model) => model.id === id)!;

/** Intl puts no-break spaces into numbers, and a test must not depend on them. */
const text = (value: string): string => value.replace(/\s/g, " ");

describe("the recorded catalog", () => {
  test("gives prices for a million tokens, the context and the vision mark", () => {
    expect(find(QWEN)).toMatchObject({
      name: "Qwen: Qwen4 35B A3B",
      contextLength: 1_048_576,
      price: { rates: [0.06, 0.003, 0.36] },
      capabilities: { vision: true, structuredOutput: true, webSearch: true },
    });
    expect(find("prime-intellect/intellect-4:free").capabilities.vision).toBeFalse();
  });
  test("keeps the price of cache writes", () => {
    expect(find("anthropic/claude-opus-5.6").price).toEqual({ rates: [4, 0.2, 20], write: 5 });
  });
  test("has no models that cannot chat or that answer with media", () => {
    const ids = catalog.map(({ id }) => id);
    expect(ids).not.toContain(`${QWEN}:batch`);
    expect(ids).not.toContain("google/lyria-4");
  });
  test("lists the default models of the app", () => {
    expect(find(PROVIDERS.openrouter.defaultModel).price).not.toBeNull();
    expect(find(cheapDefault.openrouter).price).not.toBeNull();
  });
  test("one broken entry does not hide the others, but an unknown format is an error", () => {
    const [first] = recordedCatalog.data;
    expect(parseCatalog({ data: [{ id: 1 }, first] })).toHaveLength(1);
    expect(() => parseCatalog({ data: [{ id: 1 }] })).toThrow("unknown format");
    expect(() => parseCatalog({ data: [] })).toThrow();
  });
  test("a router without a price of its own has no price instead of -1", () => {
    const auto = recordedCatalog.data.find(({ id }) => id === "openrouter/auto")!;
    const textOnly = {
      ...auto,
      architecture: { ...auto.architecture, output_modalities: ["text"] },
    };
    expect(parseCatalog({ data: [textOnly] })[0]!.price).toBeNull();
  });
});

describe("the recorded offers of the providers", () => {
  const offers = parseOffers(recordedOffers);
  test("show the price range without the tiers that a request must ask for", () => {
    expect(text(describeDollarPrices(offers))).toBe(
      "0,02-0,06 $ / 1M įvestis · 0,144-0,37 $ / 1M išvestis",
    );
  });
  test("have an equal range in euros", () => {
    expect(text(describeEuroPrices(offers, 0.5))).toBe("0,01-0,03 € · 0,072-0,185 €");
  });
  test("name each different price once, in an order that does not depend on the answer", () => {
    const { data } = recordedOffers;
    const reversed = { data: { ...data, endpoints: data.endpoints.toReversed() } };
    expect(parseOffers(reversed)).toEqual(offers);
    expect(new Set(offers.map((offer) => JSON.stringify(offer))).size).toBe(offers.length);
  });
  test("one price is no range", () => {
    expect(text(describeDollarPrices([{ rates: [4, 0.2, 20] }]))).toBe(
      "4,00 $ / 1M įvestis · 20,00 $ / 1M išvestis",
    );
  });
});

test("context and limits have a short text", () => {
  expect([describeContext(128_000), describeContext(1_048_576)]).toEqual([
    "128K kontekstas",
    "1M kontekstas",
  ]);
  expect(describeLimits({ prompt_tokens: "1000", requests_per_day: 50 })).toBe(
    "Ribos: įvesties žetonai 1000, requests per day 50",
  );
});

const jobWith = (model: string, queuedAt: string, changes = {}) =>
  buildJob({
    queuedAt,
    routeJson: JSON.stringify({
      provider: "openrouter",
      tier: "main",
      models: { local: "", cheap: "", main: model },
      ...changes,
    }),
  });

const searchIds = (search: string): string[] =>
  groupCatalog(catalog, { search, recentIds: [] }).flatMap(({ models }) =>
    models.map(({ id }) => id),
  );

describe("the order of the picker", () => {
  test("recent models come from OpenRouter jobs, the newest first and each once", () => {
    const jobs = [
      jobWith("a/old", "2026-12-01"),
      jobWith("a/new", "2026-12-03"),
      jobWith("a/old", "2026-12-02"),
      jobWith("a/other-provider", "2026-12-04", { provider: "openai" }),
      jobWith("a/local", "2026-12-05", { tier: "local" }),
    ];
    expect(recentModelIds(jobs)).toEqual(["a/new", "a/old"]);
  });
  test("is recent, then free, then paid from the cheapest", () => {
    const groups = groupCatalog(catalog, {
      search: "",
      recentIds: ["openai/gpt-6.3-astra", "gone"],
    });
    expect(groups.map(({ title }) => title)).toEqual([
      "Neseniai naudoti",
      "Nemokami",
      "Mokami, pigiausi viršuje",
    ]);
    expect(groups[0]!.models.map(({ id }) => id)).toEqual(["openai/gpt-6.3-astra"]);
    const paid = groups[2]!.models;
    const sums = paid.map(({ price }) => (price ? price.rates[0] + price.rates[2] : Infinity));
    expect(sums).toEqual(sums.toSorted((a, b) => a - b));
    expect(paid.map(({ id }) => id)).not.toContain("openai/gpt-6.3-astra");
  });
  test("a search needs every word, in the name or in the id", () => {
    expect(searchIds("35b QWEN4")).toEqual([QWEN]);
    expect(searchIds("no such model")).toEqual([]);
  });
  test("a limit counts all groups together", () => {
    const groups = groupCatalog(catalog, { search: "", recentIds: [QWEN] });
    const shown = limitGroups(groups, 2).map(({ models }) => models.length);
    expect(shown).toEqual([1, 1]);
  });
});
