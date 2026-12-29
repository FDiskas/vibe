const HEX_RADIX = 16;
const HEX_BYTE_LENGTH = 2;

/** SHA-256 as lowercase hexadecimal text. */
export const hashBytes = async (bytes: Uint8Array<ArrayBuffer>): Promise<string> => {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  return Array.from(digest, (byte) => byte.toString(HEX_RADIX).padStart(HEX_BYTE_LENGTH, "0")).join(
    "",
  );
};

export const hashText = (text: string): Promise<string> =>
  hashBytes(new TextEncoder().encode(text));
