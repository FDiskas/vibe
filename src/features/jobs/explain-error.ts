import type { JobLog } from "@/db/rows";

const EXPLANATIONS: ReadonlyArray<readonly [pattern: RegExp, text: string]> = [
  [/UNAUTHORIZED/, "Serveris prašo prieigos rakto. Įveskite jį nustatymuose."],
  [/ClientDisabled/, "DI prenumerata serveryje išjungta. Pasirinkite kitą tiekėją nustatymuose."],
  [
    /\b(?:401|403)\b|invalid.*(?:key|token)|sign(?:ed)? ?-?(?:in|out)|log ?in/i,
    "DI tiekėjas nepriėmė prisijungimo. Patikrinkite jį nustatymuose.",
  ],
  [
    /\b(?:402|429)\b|quota|credit|rate.?limit|usage limit/i,
    "Pasiektas DI tiekėjo limitas arba baigėsi kreditai. Bandykite vėliau.",
  ],
  [/\b404\b|model.*not/i, "DI tiekėjas nerado pasirinkto modelio. Pasirinkite kitą nustatymuose."],
  [
    /InvalidAiAnswerError/,
    "DI du kartus atsakė netinkamu formatu. Bandykite dar kartą arba kitą modelį.",
  ],
  [
    /fetch|network|ECONN|ENOTFOUND|timed? ?out/i,
    "Nepavyko pasiekti DI tiekėjo. Patikrinkite ryšį.",
  ],
];

/** Says in plain words what happened and what helps. The real error stays in the details. */
export const explainJobError = ({ errorName, errorMessage }: JobLog): string => {
  const text = `${errorName ?? ""} ${errorMessage ?? ""}`;
  return (
    EXPLANATIONS.find(([pattern]) => pattern.test(text))?.[1] ??
    "Darbas nepavyko. Priežastis nurodyta žemiau."
  );
};
