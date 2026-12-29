import { SparklesIcon } from "lucide-react";
import type { ReactNode } from "react";
import { EmptyState } from "@/components/empty-state";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useAllRows } from "@/db/queries";
import { JOB_KIND_LABELS } from "@/features/jobs/job-view";
import { SettingsBlock } from "@/features/settings/settings-block";
import { formatElapsed, formatNumber, formatPercent } from "@/lib/format";
import { jobStatsByKind, type ThoughtStats } from "./job-stats";

const HEADINGS = [
  "Kartai",
  "Nepavyko",
  "Vid. trukmė",
  "Simboliai",
  "Mąstymo dalis",
  "Mąstymas / riba",
];

/** On a phone the table has no header, so each number carries its own short label. */
const NumberCell = ({
  label,
  children,
}: {
  readonly label: string;
  readonly children: ReactNode;
}) => (
  <TableCell className="text-right">
    <span className="sm:hidden">{label} · </span>
    {children}
  </TableCell>
);

const BudgetUse = ({ average, averageBudget, isOverBudget }: ThoughtStats) => {
  if (average === null || averageBudget === null) return "–";
  const text = `${formatNumber(Math.round(average))} / ${formatNumber(Math.round(averageBudget))}`;
  return isOverBudget ? (
    <span className="rounded-md bg-warning px-2 py-1 text-warning-foreground">
      {text} · viršyta
    </span>
  ) : (
    text
  );
};

export const AiUsageBlock = () => {
  const stats = jobStatsByKind(useAllRows("jobLog"));
  return (
    <SettingsBlock
      title="DI darbai"
      info="„Mąstymo dalis“ – kiek visų žetonų modelis sunaudojo mąstymui. „Mąstymas / riba“ – vienos užklausos vidurkis ir darbo riba. Senesnės užklausos ribos neturėjo."
      className="lg:col-span-2"
    >
      {stats.length === 0 ? (
        <EmptyState icon={SparklesIcon} title="DI darbų dar nebuvo" />
      ) : (
        <Table className="max-sm:[&_thead]:hidden max-sm:[&_tr]:grid max-sm:[&_tr]:grid-cols-2 max-sm:[&_td]:text-left max-sm:[&_td]:whitespace-normal max-sm:[&_td:first-child]:col-span-2 max-sm:[&_td:first-child]:font-medium">
          <TableHeader>
            <TableRow>
              <TableHead>Darbas</TableHead>
              {HEADINGS.map((heading) => (
                <TableHead key={heading} className="text-right">
                  {heading}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody className="tabular-nums">
            {stats.map(({ kind, runs, failures, averageDurationMs, contextChars, thoughts }) => (
              <TableRow key={kind}>
                <TableCell>{JOB_KIND_LABELS[kind].name}</TableCell>
                <NumberCell label="Kartai">{formatNumber(runs)}</NumberCell>
                <NumberCell label="Nepavyko">{formatNumber(failures)}</NumberCell>
                <NumberCell label="Vid.">
                  {averageDurationMs === null ? "–" : formatElapsed(averageDurationMs)}
                </NumberCell>
                <NumberCell label="Simb.">{formatNumber(contextChars)}</NumberCell>
                <NumberCell label="Mąst. dalis">
                  {thoughts.share === null ? "–" : formatPercent(thoughts.share)}
                </NumberCell>
                <NumberCell label="Mąst. / riba">
                  <BudgetUse {...thoughts} />
                </NumberCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </SettingsBlock>
  );
};
