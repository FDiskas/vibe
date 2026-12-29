import type { ExchangeRate } from "./exchange-rate";

const RATE_DECIMALS = 4;
const SOURCES: Record<ExchangeRate["source"], string> = {
  ecb: "ECB",
  manual: "įrašytas ranka",
  default: "laikinas, kol ECB kursas dar negautas",
};

export const describeRate = (eurPerUsd: number): string =>
  `1 USD = ${eurPerUsd.toLocaleString("lt-LT", { minimumFractionDigits: RATE_DECIMALS, maximumFractionDigits: RATE_DECIMALS })} €`;

/** The rate with the place and the day that it comes from. */
export const describeExchangeRate = ({ eurPerUsd, source, date }: ExchangeRate): string =>
  `${describeRate(eurPerUsd)} · ${SOURCES[source]}${date ? `, ${date}` : ""}`;
