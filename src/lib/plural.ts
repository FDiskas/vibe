const rules = new Intl.PluralRules("lt-LT");

/** Lithuanian has one form for 1, 21, 31, one for 2–9, 22–29, and one for 0, 10–20, 30. */
export interface Forms {
  readonly one: string;
  readonly few: string;
  readonly other: string;
}

export const plural = (count: number, { one, few, other }: Forms): string => {
  const rule = rules.select(count);
  return `${count} ${rule === "one" ? one : rule === "few" ? few : other}`;
};
