import { readPairingCode } from "./pairing-crypto";

let pendingCode: string | null = null;

/** Takes the code out of the address. It opens the account, so it must not stay in the history. */
export const readPendingCode = (): boolean => {
  pendingCode = readPairingCode(location.hash);
  if (pendingCode) history.replaceState(null, "", "/");
  return pendingCode !== null;
};

/** Gives the scanned code out once, so it cannot be used twice. */
export const takePendingCode = (): string | null => {
  const code = pendingCode;
  pendingCode = null;
  return code;
};
