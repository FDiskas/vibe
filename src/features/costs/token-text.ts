import { formatNumber, formatPercent } from "@/lib/format";
import type { CallThinking } from "./ledger";
import type { Tokens } from "./prices";

/** The one text for the tokens of a call. The job log and the debug log both show it. */
export const describeTokens = ({
  input,
  inputDerived,
  output,
  cached,
  reasoning,
}: Tokens): string =>
  [
    `Žetonai · įvestis ${formatNumber(input)}${inputDerived ? " (išvestinė)" : ""}`,
    `atsakymas ${formatNumber(output - (reasoning ?? 0))}`,
    `mąstymas ${reasoning === undefined ? "nenurodytas" : formatNumber(reasoning)}`,
    `talpykla ${formatNumber(cached)} (${formatPercent(input > 0 ? cached / input : 0)})`,
  ].join(" · ");

export const describeThinking = ({ budget, control, outputCap }: CallThinking): string =>
  `Mąstymo riba ${formatNumber(budget)} · ${control} · išvesties riba ${formatNumber(outputCap)}`;

export const DERIVED_FROM_LIST_NOTE = "išvestinė pagal kainoraštį";
export const DERIVED_COST_NOTE = "kaina pagal išvestinę įvestį";
