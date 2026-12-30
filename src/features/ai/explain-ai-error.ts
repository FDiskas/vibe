import type { ErrorDescription } from "@/lib/api";

export interface AiErrorAdvice {
  /** What the user can do about the error. */
  readonly text: string;
  readonly isFixedInSettings: boolean;
  /** False when no rule matches, so only the original error tells what happened. */
  readonly isKnown: boolean;
}

interface AdviceRule extends Omit<AiErrorAdvice, "isKnown"> {
  readonly statuses?: ReadonlyArray<number>;
  readonly pattern: RegExp;
}

const SLOW_DOWN =
  "Per daug užklausų per trumpą laiką. Palaukite minutę ir bandykite dar kartą arba pasirinkite kitą modelį.";

/** The first match wins, so a precise reason stands before the status that several reasons share. */
const RULES: ReadonlyArray<AdviceRule> = [
  {
    pattern: /OutputLimitError/,
    text: "Šio modelio išvesties limito neužteko. DI nustatymuose pasirinkite kitą modelį.",
    isFixedInSettings: true,
  },
  {
    pattern: /LocalContextError/,
    text: "Šiam darbui vietinis modelis per mažas. Sutrumpinkite aprašymą arba naudokite API.",
    isFixedInSettings: false,
  },
  {
    pattern: /LocalModelError/,
    text: "Vietinis modelis neatliko darbo. Bandykite dar kartą arba rinkitės API.",
    isFixedInSettings: false,
  },
  {
    pattern: /RepeatedFailureError/,
    text: "Pakeiskite idėją, pasirinkite kitą vietinį modelį arba naudokite API.",
    isFixedInSettings: true,
  },
  {
    pattern: /InvalidAiAnswerError/,
    text: "Modelis atsakė netinkamu formatu. Bandykite dar kartą arba pasirinkite kitą modelį.",
    isFixedInSettings: true,
  },
  {
    pattern: /rate.?limit|too many requests|(?:retry|try again) in \d/i,
    text: SLOW_DOWN,
    isFixedInSettings: true,
  },
  {
    statuses: [402],
    pattern: /quota|\bcredits?\b|billing|can only afford/i,
    text: "Šiai užklausai neužtenka jūsų likučio arba plano. Patikrinkite juos tiekėjo puslapyje arba pasirinkite kitą modelį.",
    isFixedInSettings: true,
  },
  { statuses: [429], pattern: /usage limit/i, text: SLOW_DOWN, isFixedInSettings: true },
  {
    pattern: /\b(?:location|region|country|territory)\b/i,
    text: "Tiekėjas neteikia šios paslaugos jūsų šalyje. Pasirinkite kitą tiekėją.",
    isFixedInSettings: true,
  },
  {
    pattern:
      /response_format|json_schema|structured.output|not support|unsupported|support (?:tool|image)/i,
    text: "Modelis nepalaiko to, ko prašo ši užduotis. Pasirinkite kitą modelį arba išplėstiniuose nustatymuose išjunkite nepalaikomą galimybę.",
    isFixedInSettings: true,
  },
  {
    statuses: [401, 403],
    pattern: /invalid.*(?:key|token)|unauthorized|authentication/i,
    text: "Tiekėjas nepriėmė rakto. Įrašykite galiojantį raktą nustatymuose.",
    isFixedInSettings: true,
  },
  {
    statuses: [413],
    pattern: /context.?(?:length|window)|token limit|too (?:long|large)|maximum.*tokens/i,
    text: "Užklausa arba atsakymas šiam modeliui per ilgas. Sutrumpinkite aprašymą arba pasirinkite modelį su didesne riba.",
    isFixedInSettings: true,
  },
  {
    statuses: [404],
    pattern: /model.*not (?:found|exist|available)|no endpoints/i,
    text: "Tiekėjas nerado šio modelio. Pasirinkite kitą nustatymuose.",
    isFixedInSettings: true,
  },
  {
    pattern: /refused to answer|content.?filter/i,
    text: "Tiekėjas atsisakė atsakyti į šį turinį. Performuluokite tekstą arba pasirinkite kitą modelį.",
    isFixedInSettings: true,
  },
  {
    statuses: [500, 502, 503, 504, 529],
    pattern: /overloaded/i,
    text: "Tiekėjo paslauga laikinai neveikia arba yra perkrauta. Bandykite vėliau.",
    isFixedInSettings: false,
  },
  {
    pattern: /fetch|network|ECONN|ENOTFOUND|timed? ?out/i,
    text: "Tiekėjas nepasiekiamas. Patikrinkite interneto ryšį ir bandykite dar kartą.",
    isFixedInSettings: false,
  },
];

const FALLBACK: AiErrorAdvice = {
  text: "Patikrinkite ryšį DI nustatymuose. Jei ryšys veikia, šios užklausos nepriima pats modelis, todėl pasirinkite kitą.",
  isFixedInSettings: true,
  isKnown: false,
};

/** Providers put the HTTP status at the end of the name, at the start of the message or in its JSON. */
const statusOf = ({ name, message }: ErrorDescription): number | null => {
  const status =
    /\b(\d{3})$/.exec(name)?.[1] ??
    /^(\d{3})\b|"code":\s*(\d{3})\b/.exec(message)?.slice(1).find(Boolean);
  return status ? Number(status) : null;
};

/** Adds advice to the provider's own error. The error itself is always one press away. */
export const adviseOnAiError = (error: ErrorDescription): AiErrorAdvice => {
  const status = statusOf(error);
  const text = `${error.name} ${error.message}`;
  const rule = RULES.find(
    ({ statuses, pattern }) =>
      pattern.test(text) || (status !== null && statuses?.includes(status)),
  );
  return rule
    ? { text: rule.text, isFixedInSettings: rule.isFixedInSettings, isKnown: true }
    : FALLBACK;
};
