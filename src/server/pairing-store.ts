import { PAIRING_MAX_PENDING, PAIRING_TTL_MS } from "@/shared/limits";

interface PendingPairing {
  readonly ciphertext: string;
  readonly expiresAt: number;
}

export interface PairingStore {
  readonly put: (id: string, ciphertext: string) => boolean;
  readonly take: (id: string) => string | null;
}

/**
 * Holds end-to-end encrypted pairing envelopes in memory only. Each one can be
 * read once and disappears after two minutes. The key stays in the QR code.
 */
export const createPairingStore = (now: () => number = Date.now): PairingStore => {
  const pending = new Map<string, PendingPairing>();

  const removeExpired = (): void => {
    for (const [id, pairing] of pending) {
      if (pairing.expiresAt <= now()) pending.delete(id);
    }
  };

  return {
    put: (id, ciphertext) => {
      removeExpired();
      if (pending.has(id) || pending.size >= PAIRING_MAX_PENDING) return false;
      pending.set(id, { ciphertext, expiresAt: now() + PAIRING_TTL_MS });
      return true;
    },
    take: (id) => {
      removeExpired();
      const pairing = pending.get(id);
      pending.delete(id);
      return pairing?.ciphertext ?? null;
    },
  };
};
