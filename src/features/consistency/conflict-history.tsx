import { Undo2Icon } from "lucide-react";
import { Disclosure } from "@/components/disclosure";
import { InlineMarkdown } from "@/components/markdown/inline-markdown";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useEvolu } from "@/db/evolu";
import type { Conflict } from "@/db/rows";
import { notifyInfo } from "@/lib/notify";
import type { ConflictStatus } from "@/shared/statuses";
import { isSettled } from "./conflict-identity";
import type { ConflictRows } from "./resolve-conflict";
import { nameSource } from "./source-name";
import { undoResolution } from "./undo-resolution";

const CLOSED_LABELS: Record<ConflictStatus, string> = {
  open: "Nebegalioja, nes lyginami tik priimti sprendimai",
  dismissed: "Ne prieštaravimas",
  resolved: "Išspręsta",
  "turned-into-question": "Paversta klausimu",
};

interface SettledConflictProps {
  readonly conflict: Conflict;
  readonly rows: ConflictRows;
}

const SettledConflict = ({ conflict, rows }: SettledConflictProps) => {
  const db = useEvolu();
  const { status } = conflict;
  const undo = async (): Promise<void> => {
    const { isTextRestored } = await undoResolution(db, conflict, rows);
    if (!isTextRestored)
      notifyInfo("Prieštaravimas vėl atviras", {
        description: "Tekstas po sprendimo keitėsi, todėl palikta naujausia jo versija.",
      });
  };
  return (
    <li className="grid min-w-0 gap-2 py-3 text-sm">
      <Badge variant="secondary" className="justify-self-start whitespace-normal">
        {CLOSED_LABELS[status]}
      </Badge>
      {(["A", "B"] as const).map((side) => (
        <div key={side} className="min-w-0 [overflow-wrap:anywhere]">
          <p>
            <InlineMarkdown markdown={conflict[`statement${side}`]} />
          </p>
          <p className="text-xs text-muted-foreground">
            <InlineMarkdown markdown={nameSource(conflict[`source${side}`], rows)} />
          </p>
        </div>
      ))}
      {isSettled(conflict) && (
        <Button variant="outline" className="justify-self-start" onClick={undo}>
          <Undo2Icon />
          Grąžinti
        </Button>
      )}
    </li>
  );
};

interface ConflictHistoryProps {
  /** Settled conflicts, and those about something that is no decision now. */
  readonly conflicts: ReadonlyArray<Conflict>;
  readonly rows: ConflictRows;
}

/** What the user settled earlier. A later check does not report these pairs again. */
export const ConflictHistory = ({ conflicts, rows }: ConflictHistoryProps) =>
  conflicts.length > 0 && (
    <Disclosure title={`Išspręsti ir atmesti (${conflicts.length})`}>
      <ul className="divide-y">
        {conflicts.toReversed().map((conflict) => (
          <SettledConflict key={conflict.id} conflict={conflict} rows={rows} />
        ))}
      </ul>
    </Disclosure>
  );
