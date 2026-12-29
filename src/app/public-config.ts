import { createContext, useContext } from "react";
import { api } from "@/lib/api";
import { LOCAL_KEYS } from "@/lib/local-keys";
import { readLocal, writeLocal } from "@/lib/local-store";
import { publicConfigSchema, type PublicConfig } from "@/shared/ai-contract";
import { CONFIG_REQUEST_TIMEOUT_MS } from "@/shared/limits";

const OFFLINE_CONFIG: PublicConfig = {
  relayUrl: null,
  accessTokenRequired: false,
  buildId: "",
};

const readCached = (): PublicConfig | null => {
  try {
    return publicConfigSchema.parse(JSON.parse(readLocal(LOCAL_KEYS.publicConfig) ?? ""));
  } catch {
    return null;
  }
};

const fetchConfig = async (): Promise<PublicConfig> => {
  const config = await api.config(undefined, {
    signal: AbortSignal.timeout(CONFIG_REQUEST_TIMEOUT_MS),
  });
  writeLocal(LOCAL_KEYS.publicConfig, JSON.stringify(config));
  return config;
};

export interface LoadedConfig {
  readonly config: PublicConfig;
  /** Resolves to true when the server has another relay than the one in use. */
  readonly relayChanged: Promise<boolean>;
}

/** Starts from the last known values, so the board opens at once and without a network. */
export const loadPublicConfig = async (): Promise<LoadedConfig> => {
  const cached = readCached();
  const fresh = fetchConfig();
  if (!cached) {
    return {
      config: await fresh.catch(() => OFFLINE_CONFIG),
      relayChanged: Promise.resolve(false),
    };
  }
  return {
    config: cached,
    relayChanged: fresh.then(({ relayUrl }) => relayUrl !== cached.relayUrl).catch(() => false),
  };
};

export const PublicConfigContext = createContext<PublicConfig>(OFFLINE_CONFIG);
export const usePublicConfig = (): PublicConfig => useContext(PublicConfigContext);
