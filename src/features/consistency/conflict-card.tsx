import { CheckIcon, CircleHelpIcon, TriangleAlertIcon, XIcon } from "lucide-react";
import { InlineMarkdown } from "@/components/markdown/inline-markdown";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { useEvolu } from "@/db/evolu";
import type { Conflict } from "@/db/rows";
import { notifyWithUndo } from "@/lib/notify";
import { cn } from "cn";
import { hasUnknownSource, reviewReason } from "./conflict-plan";
import { dismissConflict, reopenConflict } from "./conflict-store";
import { chooseWinner, turnIntoQuestion, type ConflictRows } from "./resolve-conflict";
import { nameSource } from "./source-name";

interface ConflictCardProps {
  readonly conflict: Conflict;
  readonly rows: ConflictRows;
}

/** A contradiction, or a question whether there is one, with everything that the user can do about it. */
export const ConflictCard = ({ conflict, rows }: ConflictCardProps) => {
  const db = useEvolu();
  const review = reviewReason(conflict);
  const isToVerify = Boolean(conflict.isUncertain) || hasUnknownSource(conflict);
  const dismiss = (): void => {
    dismissConflict(db, conflict.id);
    notifyWithUndo("Prieštaravimas atmestas", () => reopenConflict(db, conflict.id));
  };
  return (
    <Alert className={cn(!isToVerify && "bg-warning text-warning-foreground")}>
      {isToVerify ? <CircleHelpIcon /> : <TriangleAlertIcon />}
      <AlertTitle>
        {isToVerify ? "Ar šie teiginiai suderinami?" : "Teiginiai prieštarauja vienas kitam"}
      </AlertTitle>
      <AlertDescription className={cn("grid gap-3", !isToVerify && "text-warning-foreground")}>
        {review && <p>{review}</p>}
        {!review && isToVerify && (
          <p>Amber nėra tikra, ar tai prieštaravimas. Patikrinkite patys, tai nieko nestabdo.</p>
        )}
        {(["A", "B"] as const).map((side) => (
          <div key={side} className="grid gap-1">
            <p className="font-medium break-words">
              <InlineMarkdown markdown={conflict[`statement${side}`]} />
            </p>
            <p className="text-xs">
              <InlineMarkdown markdown={nameSource(conflict[`source${side}`], rows)} />
            </p>
            {!review && (
              <Button
                variant="outline"
                className="justify-self-start text-foreground"
                onClick={() => chooseWinner(db, { ...rows, conflict, winner: side })}
              >
                <CheckIcon />
                Teisingas šis
              </Button>
            )}
          </div>
        ))}
        <div className="flex flex-wrap gap-2">
          <Button variant="ghost" onClick={() => turnIntoQuestion(db, conflict)}>
            <CircleHelpIcon />
            Kurti klausimą
          </Button>
          <Button variant="ghost" onClick={dismiss}>
            <XIcon />
            Tai ne prieštaravimas
          </Button>
        </div>
      </AlertDescription>
    </Alert>
  );
};
