import { api } from "@/lib/api";
import {
  buildPairingLink,
  createPairingCode,
  decryptPayload,
  derivePairingId,
  encryptPayload,
  type PairingPayload,
} from "./pairing-crypto";

export const createPairingLink = async (payload: PairingPayload): Promise<string> => {
  const code = createPairingCode();
  const { accepted } = await api.pairing.create({
    id: await derivePairingId(code),
    ciphertext: await encryptPayload(code, payload),
  });
  if (!accepted)
    throw new Error("The server holds too many pairing codes. Try again in two minutes.");
  return buildPairingLink(location.origin, code);
};

/** Returns null when the code has expired or somebody already used it. */
export const claimPairing = async (code: string): Promise<PairingPayload | null> => {
  const { ciphertext } = await api.pairing.claim({
    id: await derivePairingId(code),
  });
  return ciphertext === null ? null : decryptPayload(code, ciphertext);
};
