const CENT = 0.01;

const inCents = (euros: number): string =>
  (Math.max(0, Math.ceil(euros / CENT - 1e-9)) * CENT).toLocaleString("lt-LT", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

/** What a paid action costs, for people. It rounds up, so a button never promises too little. */
export const describeRoundedPrice = (estimate: number | null): string => {
  if (estimate === null) return "kaina nežinoma";
  if (estimate === 0) return "nemokamai";
  return estimate <= CENT ? "iki 0,01 €" : `apie ${inCents(estimate)} €`;
};

/** What was spent. A sum below one cent is not "zero", because something was paid. */
export const describeSpent = (euros: number): string =>
  euros > 0 && euros < CENT ? "iki 0,01 €" : `${inCents(euros)} €`;
