import type { JobLog } from "@/db/rows";
import { checkRecordOf } from "./check-record";

const VERSION_CHARS = 8;

/** What the job log keeps about a check besides its result. */
export const CheckDetails = ({ job }: { readonly job: JobLog }) => {
  const record = checkRecordOf(job);
  if (!record) return null;
  const isContradictions = record.check === "contradictions";
  return (
    <>
      <p className="text-xs text-muted-foreground tabular-nums">
        Sprendimų rinkinio versija: {record.version.slice(0, VERSION_CHARS)}
        {isContradictions &&
          record.excluded > 0 &&
          ` · praleista jau išspręstų porų: ${record.excluded}`}
      </p>
      {isContradictions && record.isUnstable && (
        <p className="text-xs text-destructive">
          Modelio klaida: tie patys sprendimai šį kartą davė kitą rezultatą. Paliktas ankstesnis.
        </p>
      )}
    </>
  );
};
