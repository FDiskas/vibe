import { InfoIcon, XIcon } from "lucide-react";
import { Link } from "@/app/link";
import { archivePath } from "@/app/router";
import { IconButton } from "@/components/icon-button";
import { Button } from "@/components/ui/button";
import { useHasLegacyIdeas } from "@/db/legacy-ideas";
import { LOCAL_KEYS } from "@/lib/local-keys";
import { useLocalValue, writeLocal } from "@/lib/local-store";

/** Tells once where the ideas of the removed columns are. */
export const StatusNotice = () => {
  const hasLegacyIdeas = useHasLegacyIdeas();
  const isClosed = useLocalValue(LOCAL_KEYS.statusNoticeClosed) !== null;
  if (!hasLegacyIdeas || isClosed) return null;
  return (
    <aside
      aria-label="Lentos pakeitimai"
      className="mx-4 mt-3 flex items-start gap-3 rounded-lg border bg-muted/50 py-1 pr-1 pl-3 text-sm"
    >
      <InfoIcon className="mt-3 size-4 shrink-0 text-primary" aria-hidden />
      <div className="flex flex-1 flex-wrap items-center gap-x-4">
        <p className="py-2.5 text-pretty">
          Lentoje liko keturi stulpeliai. Idėjos iš „Analizuojama“ ir „Įgyvendinama“ dabar yra
          stulpelyje „Paruošta“, o iš „Atšaukta“ – archyve. Niekas neprarasta.
        </p>
        <Button variant="link" className="px-0" asChild>
          <Link href={archivePath}>Atverti archyvą</Link>
        </Button>
      </div>
      <IconButton
        label="Uždaryti pranešimą"
        icon={<XIcon />}
        onClick={() => writeLocal(LOCAL_KEYS.statusNoticeClosed, "1")}
      />
    </aside>
  );
};
