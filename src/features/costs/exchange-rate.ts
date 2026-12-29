import { z } from "zod";
import { LOCAL_KEYS } from "@/lib/local-keys";

/** Used only until the first rate arrives. Older versions of the app always used it. */
export const DEFAULT_EUR_PER_USD = 0.9;

const RATE_URL =
  "https://data-api.ecb.europa.eu/service/data/EXR/D.USD.EUR.SP00.A?lastNObservations=1&format=jsondata&detail=dataonly";
const DATE_LENGTH = "2026-01-01".length;

export interface ExchangeRate {
  readonly eurPerUsd: number;
  readonly source: "ecb" | "manual" | "default";
  /** The day of the rate, or null for the built-in one. */
  readonly date: string | null;
}

const storedRateSchema = z.object({
  eurPerUsd: z.number().positive(),
  date: z.string(),
  savedAt: z.number(),
});
export type StoredRate = z.infer<typeof storedRateSchema>;

const ecbSchema = z.object({
  dataSets: z.tuple([
    z.object({
      series: z.record(
        z.string(),
        z.object({ observations: z.record(z.string(), z.tuple([z.number().positive()])) }),
      ),
    }),
  ]),
  structure: z.object({
    dimensions: z.object({
      observation: z.tuple([z.object({ values: z.tuple([z.object({ id: z.string() })]) })]),
    }),
  }),
});

/** The ECB tells how many dollars one euro costs. The app needs the opposite. */
export const parseEcbRate = (payload: unknown): Omit<StoredRate, "savedAt"> => {
  const { dataSets, structure } = ecbSchema.parse(payload);
  const [series] = Object.values(dataSets[0].series);
  const [observation] = Object.values(series?.observations ?? {});
  if (!observation) throw new Error("The ECB answer has no rate.");
  const [day] = structure.dimensions.observation[0].values;
  return { eurPerUsd: 1 / observation[0], date: day.id.slice(0, DATE_LENGTH) };
};

export const readStoredRate = (): StoredRate | null => {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(LOCAL_KEYS.exchangeRate) ?? "null");
    return storedRateSchema.safeParse(stored).data ?? null;
  } catch {
    return null;
  }
};

export const fetchEcbRate = async (): Promise<StoredRate> => {
  const response = await fetch(RATE_URL);
  if (!response.ok) throw new Error(`ECB: HTTP ${response.status}`);
  const rate = { ...parseEcbRate(await response.json()), savedAt: Date.now() };
  localStorage.setItem(LOCAL_KEYS.exchangeRate, JSON.stringify(rate));
  return rate;
};

export interface ManualRate {
  readonly eurPerUsd: number;
  readonly date: string;
}

/** The rate of the user wins, then the last one of the ECB. */
export const chooseRate = (
  manual: ManualRate | null,
  ecb: Pick<StoredRate, "eurPerUsd" | "date"> | null,
): ExchangeRate => {
  if (manual) return { ...manual, source: "manual" };
  if (ecb) return { eurPerUsd: ecb.eurPerUsd, date: ecb.date, source: "ecb" };
  return { eurPerUsd: DEFAULT_EUR_PER_USD, date: null, source: "default" };
};
