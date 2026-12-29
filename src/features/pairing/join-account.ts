import { MnemonicFromString, mnemonicToOwnerSecret } from "@evolu/common";
import type { App } from "@/db/evolu";
import { LOCAL_KEYS } from "@/lib/local-keys";
import { writeLocal } from "@/lib/local-store";
import { claimPairing } from "./pairing-client";
import { readPairingCode } from "./pairing-crypto";

/** A problem that the user can solve, already explained in plain words. */
export class JoinError extends Error {
  override readonly name = "JoinError";
}

const openAccount = async (app: App, mnemonic: string): Promise<void> => {
  const parsed = MnemonicFromString.fromUnknown(mnemonic.trim().toLowerCase().replace(/\s+/g, " "));
  if (!parsed.ok) throw new JoinError("Atkūrimo frazė netinka. Patikrinkite, ar yra visi žodžiai.");
  const added = await app.add(mnemonicToOwnerSecret(parsed.value));
  if (!added.ok) throw new Error(added.error.type);
};

const joinWithCode = async (app: App, code: string): Promise<void> => {
  const payload = await claimPairing(code);
  if (!payload) {
    throw new JoinError(
      "Kodas nebegalioja arba jau panaudotas. Sukurkite naują kitame įrenginyje.",
    );
  }
  if (payload.accessToken) writeLocal(LOCAL_KEYS.accessToken, payload.accessToken);
  await openAccount(app, payload.mnemonic);
};

/** Opens an account from a pairing link, a pairing code or the recovery phrase. */
export const joinAccount = (app: App, text: string): Promise<void> => {
  const code = readPairingCode(text);
  return code ? joinWithCode(app, code) : openAccount(app, text);
};

export const describeJoinError = (error: unknown): string =>
  error instanceof JoinError
    ? error.message
    : "Nepavyko prisijungti. Patikrinkite interneto ryšį ir bandykite dar kartą.";
