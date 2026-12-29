const LOCALE = "lt-LT";
const SMALLEST_SHOWN = 0.000001;
const MIN_DECIMALS = 2;
const COST_DECIMALS = 6;
/** Prices for a million tokens are larger than the cost of one job. */
const PRICE_DECIMALS = 4;

type Currency = "€" | "$";

const format = (amount: number, maximumFractionDigits: number): string =>
  amount === 0
    ? "0"
    : amount.toLocaleString(LOCALE, {
        minimumFractionDigits: MIN_DECIMALS,
        maximumFractionDigits,
      });

const formatCostAmount = (amount: number, currency: Currency): string =>
  amount > 0 && amount < SMALLEST_SHOWN
    ? `<0,000001 ${currency}`
    : `${format(amount, COST_DECIMALS)} ${currency}`;

export const euro = (amount: number | null): string =>
  amount === null ? "kaina nežinoma" : formatCostAmount(amount, "€");

export const dollar = (amount: number): string => formatCostAmount(amount, "$");

export interface Range {
  readonly low: number;
  readonly high: number;
}

const formatRange = ({ low, high }: Range, decimals: number, currency: Currency): string => {
  const [from, to] = [format(low, decimals), format(high, decimals)];
  return from === to ? `${to} ${currency}` : `${from}-${to} ${currency}`;
};

/** One number when both ends look the same, because equal numbers are no range for the reader. */
export const formatCostRange = (range: Range): string => formatRange(range, COST_DECIMALS, "€");

export const formatPriceRange = (range: Range, currency: Currency): string =>
  formatRange(range, PRICE_DECIMALS, currency);
