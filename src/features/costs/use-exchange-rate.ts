import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { useSettings } from "@/features/settings/setting-store";
import { DAY_MS, msUntilRefresh } from "@/lib/refresh";
import { chooseRate, fetchEcbRate, readStoredRate, type ExchangeRate } from "./exchange-rate";

/** The rate for every amount on screen. Only a device that uses an AI provider asks the ECB. */
export const useExchangeRate = (): ExchangeRate => {
  const { exchangeRate: manual, providerId } = useSettings();
  const { data } = useQuery({
    queryKey: ["ecb-rate"],
    queryFn: fetchEcbRate,
    enabled: providerId !== null && manual === null,
    initialData: () => readStoredRate() ?? undefined,
    initialDataUpdatedAt: () => readStoredRate()?.savedAt,
    staleTime: DAY_MS,
    refetchInterval: ({ state }) => msUntilRefresh(state.dataUpdatedAt, Date.now()),
  });
  return useMemo(() => chooseRate(manual, data ?? null), [manual, data]);
};
