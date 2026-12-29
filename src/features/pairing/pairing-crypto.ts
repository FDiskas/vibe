import { z } from "zod";

const CODE_BYTES = 16;
const ID_BYTES = 24;
const IV_BYTES = 12;
const KEY_BITS = 256;
const BITS_PER_BYTE = 8;
const CODE_PATTERN = /^[\w-]{22}$/;
const HASH_KEY = "p";
const BASE64_URL = { alphabet: "base64url", omitPadding: true } as const;

const payloadSchema = z.object({
  mnemonic: z.string(),
  accessToken: z.string().nullable(),
});
export type PairingPayload = z.infer<typeof payloadSchema>;

export const createPairingCode = (): string =>
  crypto.getRandomValues(new Uint8Array(CODE_BYTES)).toBase64(BASE64_URL);

/** The code sits after `#`, so browsers never send it to the server. */
export const buildPairingLink = (origin: string, code: string): string =>
  `${origin}/#${HASH_KEY}=${code}`;

/** Accepts a hash, a full link or the bare code. */
export const readPairingCode = (text: string): string | null => {
  const trimmed = text.trim();
  if (CODE_PATTERN.test(trimmed)) return trimmed;
  const hash = trimmed.slice(trimmed.indexOf("#") + 1);
  const code = trimmed.includes("#") ? new URLSearchParams(hash).get(HASH_KEY) : null;
  return code && CODE_PATTERN.test(code) ? code : null;
};

const deriveBits = async (code: string, purpose: string, bytes: number): Promise<ArrayBuffer> => {
  const material = await crypto.subtle.importKey(
    "raw",
    Uint8Array.fromBase64(code, { alphabet: "base64url" }),
    "HKDF",
    false,
    ["deriveBits"],
  );
  return crypto.subtle.deriveBits(
    {
      name: "HKDF",
      hash: "SHA-256",
      salt: new Uint8Array(),
      info: new TextEncoder().encode(`vibe-pairing:${purpose}`),
    },
    material,
    bytes * BITS_PER_BYTE,
  );
};

const deriveKey = async (code: string): Promise<CryptoKey> =>
  crypto.subtle.importKey(
    "raw",
    await deriveBits(code, "key", KEY_BITS / BITS_PER_BYTE),
    "AES-GCM",
    false,
    ["encrypt", "decrypt"],
  );

/** The server sees only this id, from which nobody can find the code or the key. */
export const derivePairingId = async (code: string): Promise<string> =>
  new Uint8Array(await deriveBits(code, "id", ID_BYTES)).toBase64(BASE64_URL);

export const encryptPayload = async (code: string, payload: PairingPayload): Promise<string> => {
  const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES));
  const encrypted = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    await deriveKey(code),
    new TextEncoder().encode(JSON.stringify(payload)),
  );
  return new Uint8Array([...iv, ...new Uint8Array(encrypted)]).toBase64(BASE64_URL);
};

export const decryptPayload = async (code: string, ciphertext: string): Promise<PairingPayload> => {
  const bytes = Uint8Array.fromBase64(ciphertext, { alphabet: "base64url" });
  const decrypted = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: bytes.subarray(0, IV_BYTES) },
    await deriveKey(code),
    bytes.subarray(IV_BYTES),
  );
  return payloadSchema.parse(JSON.parse(new TextDecoder().decode(decrypted)));
};
