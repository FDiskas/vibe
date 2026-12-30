import { useMemo } from "react";
import { useAllRows } from "@/db/queries";
import type { IdeaId } from "@/db/schema";
import { useExchangeRate } from "@/features/costs/use-exchange-rate";
import { useNow } from "@/lib/use-now";
import { summarizeCards, type CardSummary } from "./card-summary";

/** Reads every table once for the whole board, so a card needs no query of its own. */
export const useCardSummaries = (): ((ideaId: IdeaId) => CardSummary) => {
  const ideas = useAllRows("idea");
  const questions = useAllRows("question");
  const conflicts = useAllRows("conflict");
  const items = useAllRows("verificationItem");
  const proposals = useAllRows("proposal");
  const reports = useAllRows("analysisReport");
  const technologyItems = useAllRows("technologyItem");
  const attachments = useAllRows("attachment");
  const jobs = useAllRows("jobLog");
  const { eurPerUsd } = useExchangeRate();
  // A job writes its row when it starts, ends or gets stuck, so no running clock is needed here.
  const now = useNow(false);
  return useMemo(() => {
    const summaries = summarizeCards({
      ideas,
      questions,
      conflicts,
      items,
      proposals,
      reports,
      technologyItems,
      attachments,
      jobs,
      eurPerUsd,
      now,
    });
    return (ideaId) => summaries.get(ideaId)!;
  }, [
    ideas,
    questions,
    conflicts,
    items,
    proposals,
    reports,
    technologyItems,
    attachments,
    jobs,
    eurPerUsd,
    now,
  ]);
};
