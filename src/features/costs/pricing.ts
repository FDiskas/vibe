import { useMemo } from "react";
import type { Db } from "@/db/evolu";
import { loadAllRows, useAllRows } from "@/db/queries";
import { readSettings, useSettings } from "@/features/settings/setting-store";
import type { Pricing } from "./charge";
import { chooseRate, readStoredRate } from "./exchange-rate";
import { toSnapshots, type PriceSnapshot } from "./price-snapshot";
import { useExchangeRate } from "./use-exchange-rate";

export const useSnapshots = (): PriceSnapshot[] => {
  const rows = useAllRows("priceSnapshot");
  return useMemo(() => toSnapshots(rows), [rows]);
};

export const usePricing = (): Pricing => {
  const { rates } = useSettings();
  const { eurPerUsd } = useExchangeRate();
  const snapshots = useSnapshots();
  return useMemo(() => ({ rates, snapshots, eurPerUsd }), [rates, snapshots, eurPerUsd]);
};

/** The same prices for work outside of a component. */
export const loadPricing = async (db: Db): Promise<Pricing> => {
  const [settingRows, snapshotRows] = await Promise.all([
    loadAllRows(db, "setting"),
    loadAllRows(db, "priceSnapshot"),
  ]);
  const { rates, exchangeRate } = readSettings(settingRows);
  const { eurPerUsd } = chooseRate(exchangeRate, readStoredRate());
  return { rates, snapshots: toSnapshots(snapshotRows), eurPerUsd };
};
