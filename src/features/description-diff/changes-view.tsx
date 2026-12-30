import { ChevronDownIcon, ChevronUpIcon } from "lucide-react";
import { useMemo } from "react";
import { IconButton } from "@/components/icon-button";
import { shortenText } from "@/lib/text";
import { listChanges } from "./changes";
import { diffDescriptions } from "./description-diff";
import { DiffBlockRow } from "./diff-block-row";
import { formatSummary, summarizeDiff } from "./summary";
import { useChangeNavigation } from "./use-change-navigation";

/** A screen reader needs the gist of a change. The whole text is in the list below. */
const ANNOUNCED_CHARS = 200;

interface ChangesViewProps {
  readonly before: string;
  readonly after: string;
}

const NoChanges = ({ before, after }: ChangesViewProps) => (
  <p className="text-sm text-pretty text-muted-foreground">
    {before.trim() === after.trim()
      ? "Pakeitimų nėra."
      : "Žodžiai ir formatavimas nesiskiria. Skiriasi tik tai, kaip užrašytas pats tekstas, pavyzdžiui, tušti tarpai."}
  </p>
);

/** Shows what changed between the texts of the other two tabs, down to single words. */
export const ChangesView = ({ before, after }: ChangesViewProps) => {
  const blocks = useMemo(() => diffDescriptions(before, after), [before, after]);
  const changes = useMemo(() => listChanges(blocks), [blocks]);
  const summary = useMemo(() => formatSummary(summarizeDiff(blocks)), [blocks]);
  const { listRef, position, goNext, goPrevious } = useChangeNavigation();
  const current = position === null ? undefined : changes[position];
  if (changes.length === 0) return <NoChanges before={before} after={after} />;
  return (
    <div className="grid min-w-0 gap-2">
      <p data-diff-summary className="text-sm text-pretty">
        {summary}
      </p>
      <div className="sticky -top-3 z-10 flex items-center gap-2 border-b bg-card py-2">
        <p role="status" className="min-w-0 flex-1 text-sm text-muted-foreground tabular-nums">
          {current === undefined ? (
            `Pakeitimų vietų: ${changes.length}`
          ) : (
            <>
              {position! + 1} iš {changes.length}
              <span className="sr-only">: {shortenText(current, ANNOUNCED_CHARS)}</span>
            </>
          )}
        </p>
        <IconButton
          variant="outline"
          label="Ankstesnis pakeitimas"
          icon={<ChevronUpIcon />}
          onClick={goPrevious}
        />
        <IconButton
          variant="outline"
          label="Kitas pakeitimas"
          icon={<ChevronDownIcon />}
          onClick={goNext}
        />
      </div>
      <div ref={listRef} className="grid min-w-0 divide-y rounded-md border text-sm">
        {blocks.map((block, index) => (
          <DiffBlockRow key={index} block={block} />
        ))}
      </div>
    </div>
  );
};
