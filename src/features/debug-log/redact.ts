const hidden = "[paslėpta]";

// Preserve ordinary URLs and whitespace in prompts. Headers can also be embedded
// as escaped JSON in a provider's error body or in generated text.
export function redact(text: string, secrets: readonly string[]): string {
  let safe = text;
  for (const secret of secrets) {
    if (!secret) continue;
    for (const form of [secret, JSON.stringify(secret).slice(1, -1), encodeURIComponent(secret)]) {
      safe = safe.replaceAll(form, hidden);
    }
  }
  return safe
    .replace(/(?:proxy-)?authorization\\?["']?\s*[:=]\s*\\?["']?[^"'\r\n\\]*/gi, hidden)
    .replace(/\b(?:bearer|basic)\s+[\w.~+/=-]+/gi, hidden)
    .replace(
      /\b(?:x[-_]?(?:goog[-_]?)?)?api[-_ ]?key\b(?:\s+(?:provided|is))?\s*[:=]?\s*\\?["']?\s*[:=]?\s*\\?["']?[\w.+/~=-]+/gi,
      hidden,
    )
    .replace(
      /((?:access|refresh|oauth2?|id|auth)[_ -]?token|client[_ -]?secret|code_verifier|\btoken|\bsecret|\bpassword|[?&#](?:key|code))\\?["']?\s*[:=]\s*\\?["']?[^\\\s"'&,;}\]]+/gi,
      hidden,
    )
    .replace(
      /\b(?:sk|pk|rk)-[\w-]{6,}|\bAIza[\w-]{20,}|\beyJ[\w-]+\.[\w-]+\.[\w-]+|\b(?:ya29\.|gh[pousr]_|github_pat_)[\w.-]+/gi,
      hidden,
    )
    .replace(/(https?:\/\/)[^\s/@"'<>]+@/gi, "$1" + hidden + "@")
    .replace(/data:image\/[\w.+-]+;base64,[\w+/=]+/gi, "[vaizdas]");
}
