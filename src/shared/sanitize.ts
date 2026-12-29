const REDACTED = "[paslėpta]";

const SECRET_PATTERNS: ReadonlyArray<readonly [pattern: RegExp, replacement: string]> = [
  [/\b(Bearer|Basic)\s+[\w.~+/=-]+/gi, `$1 ${REDACTED}`],
  [
    /("?(?:authorization|x-api-key|x-goog-api-key|x-app-access-token|api[_-]?key|access[_-]?token|refresh[_-]?token|client[_-]?secret|code_verifier|token|secret|password)"?\s*[:=]\s*)(?!"?(?:Bearer|Basic)\b)("[^"]*"|'[^']*'|[^\s,;&}\]]+)/gi,
    `$1${REDACTED}`,
  ],
  [/\b(?:sk|pk|rk)-[\w-]{8,}/g, REDACTED],
  [/\bAIza[\w-]{20,}/g, REDACTED],
  [/\beyJ[\w-]+\.[\w-]+\.[\w-]+/g, REDACTED],
  [/(https?:\/\/[^\s?#"'<>]+)\?[^\s"'<>]*/gi, `$1?${REDACTED}`],
  [/(https?:\/\/)[^\s/@"'<>]+@/gi, `$1${REDACTED}@`],
];

const escapeRegExp = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Removes credentials from text before it is stored or shown. Pass the secrets
 * in use so that a key in an unknown format is removed too.
 */
export const sanitizeSecrets = (text: string, knownSecrets: ReadonlyArray<string> = []): string => {
  const withoutKnown = knownSecrets
    .filter((secret) => secret.length > 0)
    .reduce(
      (result, secret) => result.replace(new RegExp(escapeRegExp(secret), "g"), REDACTED),
      text,
    );
  return SECRET_PATTERNS.reduce(
    (result, [pattern, replacement]) => result.replace(pattern, replacement),
    withoutKnown,
  );
};
