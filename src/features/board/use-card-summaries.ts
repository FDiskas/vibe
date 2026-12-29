import { useMemo } from "react";
import { useAllRows } from "@/db/queries";
import { useExchangeRate } from "@/features/costs/use-exchange-rate";
import { summarizeCards, type CardSummary } from "./card-summary";

/** Reads every table once for the whole board, so a card needs no query of its own. */
export const useCardSummaries = (): ((ideaId: string) => CardSummary) => {
  const questions = useAllRows("question");
  const conflicts = useAllRows("conflict");
  const items = useAllRows("verificationItem");
  const attachments = useAllRows("attachment");
  const jobs = useAllRows("jobLog");
  const { eurPerUsd } = useExchangeRate();
  return useMemo(
    () => summarizeCards({ questions, conflicts, items, attachments, jobs, eurPerUsd }),
    [questions, conflicts, items, attachments, jobs, eurPerUsd],
  );
};
