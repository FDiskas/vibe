/** Opaque state that providers add to an answer. The app never sends it back, so nothing keeps it. */
const SIGNATURE_KEY = /^(?:thought_?signature|signature|encrypted_\w+)$/i;

const isOpaque = (holder: unknown, key: string): boolean =>
  SIGNATURE_KEY.test(key) ||
  // Claude and OpenRouter keep hidden thoughts in the `data` of a block of this type.
  (key === "data" &&
    typeof holder === "object" &&
    holder !== null &&
    "type" in holder &&
    /redacted_thinking|encrypted/.test(String(holder.type)));

/** Replaces each signature in a raw answer with its size. Other text stays exactly as it came. */
export const stripSignatures = (raw: string): string => {
  let hasSignature = false;
  try {
    const cleaned: unknown = JSON.parse(raw, function strip(this: unknown, key, value: unknown) {
      if (typeof value !== "string" || !value || !isOpaque(this, key)) return value;
      if (value.startsWith("[parašas")) return value;
      hasSignature = true;
      return `[parašas, ${value.length} simb.]`;
    });
    return hasSignature ? JSON.stringify(cleaned) : raw;
  } catch {
    return raw;
  }
};
