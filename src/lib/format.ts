const LOCALE = "lt-LT";
const BYTE_UNITS = ["B", "KB", "MB", "GB"] as const;
const BYTES_PER_UNIT = 1024;
const SECONDS_PER_MINUTE = 60;
const MS_PER_SECOND = 1000;

const dateTimeFormat = new Intl.DateTimeFormat(LOCALE, {
  dateStyle: "short",
  timeStyle: "short",
});
const numberFormat = new Intl.NumberFormat(LOCALE);
const decimalFormat = new Intl.NumberFormat(LOCALE, {
  maximumFractionDigits: 1,
});

export const formatDateTime = (value: string | number): string =>
  dateTimeFormat.format(new Date(value));

const ageFormat = new Intl.RelativeTimeFormat(LOCALE, { numeric: "always" });
const AGE_UNITS = [
  ["day", 24 * 60 * SECONDS_PER_MINUTE * MS_PER_SECOND],
  ["hour", 60 * SECONDS_PER_MINUTE * MS_PER_SECOND],
  ["minute", SECONDS_PER_MINUTE * MS_PER_SECOND],
] as const;

/** Shows how old something is, for example "prieš 3 dienas". */
export const formatAge = (since: number, now: number): string => {
  const age = Math.max(0, now - since);
  const [unit, length] = AGE_UNITS.find(([, ms]) => age >= ms) ?? [null, 1];
  return unit ? ageFormat.format(-Math.floor(age / length), unit) : "ką tik";
};

export const formatNumber = (value: number): string => numberFormat.format(value);

export const formatPercent = (ratio: number): string => `${decimalFormat.format(ratio * 100)} %`;

export const formatBytes = (bytes: number): string => {
  const unit = Math.min(
    BYTE_UNITS.length - 1,
    bytes > 0 ? Math.floor(Math.log(bytes) / Math.log(BYTES_PER_UNIT)) : 0,
  );
  return `${decimalFormat.format(bytes / BYTES_PER_UNIT ** unit)} ${BYTE_UNITS[unit]}`;
};

/** Shows a short duration with tenths of a second, for example 0,8 s. */
export const formatResponseTime = (milliseconds: number): string =>
  milliseconds < SECONDS_PER_MINUTE * MS_PER_SECOND
    ? `${decimalFormat.format(milliseconds / MS_PER_SECOND)} s`
    : formatElapsed(milliseconds);

/** Shows a duration as minutes and seconds, for example 0:42. */
export const formatElapsed = (milliseconds: number): string => {
  const seconds = Math.max(0, Math.floor(milliseconds / MS_PER_SECOND));
  const rest = String(seconds % SECONDS_PER_MINUTE).padStart(2, "0");
  return `${Math.floor(seconds / SECONDS_PER_MINUTE)}:${rest}`;
};
