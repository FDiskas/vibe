import { ChevronDownIcon, Trash2Icon } from "lucide-react";
import { useEffect, useState } from "react";
import { ActionButton } from "@/components/action-button";
import { InfoTip } from "@/components/info-tip";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { useEvolu } from "@/db/evolu";
import { euro } from "@/features/costs/ledger";
import { JOB_KIND_LABELS } from "@/features/jobs/job-view";
import { confirmPaid } from "@/features/routing/confirm-paid";
import { tiers, type Tier } from "@/features/routing/route";
import { confirm } from "@/lib/confirm";
import { formatDateTime } from "@/lib/format";
import { notifyError } from "@/lib/notify";
import type { DebugEntry } from "./entry";
import { EntryDetails } from "./entry-details";
import { planReplay, replay } from "./replay";
import { clearLog, readLog, watchLog } from "./store";

const statuses = { success: "Pavyko", failed: "Nepavyko", repeated: "Kartota" };

function Summary({ entry }: { entry: DebugEntry }) {
  const { jobKind, status } = entry;
  const name = jobKind === "connection-test" ? "Ryšio tikrinimas" : JOB_KIND_LABELS[jobKind].name;
  return (
    <>
      <span className="grid min-w-0 gap-1 [overflow-wrap:anywhere]">
        <span className="flex flex-wrap items-center gap-2">
          <span className="font-medium">{entry.ideaTitle || name}</span>
          <Badge
            variant={status === "failed" ? "destructive" : "secondary"}
            className={
              status === "repeated"
                ? "bg-warning text-warning-foreground"
                : status === "success"
                  ? "bg-primary/10 text-primary"
                  : ""
            }
          >
            {statuses[status]}
          </Badge>
        </span>
        <span className="text-xs text-muted-foreground">
          {entry.replayOf && "Pakartota · "}
          {entry.automatic && "Automatiškai · "}
          {entry.ideaTitle && name + " · "}
          {tiers[entry.tier]} · {entry.model}
        </span>
        <span className="text-xs tabular-nums">
          <time dateTime={entry.at}>{formatDateTime(entry.at)}</time> · {euro(entry.cost)} ·{" "}
          {entry.durationMs} ms
        </span>
      </span>
      <ChevronDownIcon className="size-4 shrink-0 text-muted-foreground group-aria-expanded:rotate-180" />
    </>
  );
}

function Entries() {
  const db = useEvolu();
  const owner = db.appOwner.id;
  const [entries, setEntries] = useState<DebugEntry[]>();
  const [selected, select] = useState("");
  const [busy, setBusy] = useState(false);
  // Keep the comparison visible even when replaying the oldest of ten evicts it.
  const [source, setSource] = useState<DebugEntry>();
  useEffect(() => {
    let active = true;
    const refresh = () => {
      void readLog(owner)
        .then((rows) => {
          if (!active) return;
          setEntries(rows);
          if (!rows.length) setSource(undefined);
        })
        .catch(() => notifyError("Nepavyko atverti žurnalo."));
    };
    const stop = watchLog(refresh);
    refresh();
    return () => {
      active = false;
      stop();
    };
  }, [owner]);

  async function run(entry: DebugEntry, tier: Tier) {
    setBusy(true);
    try {
      if (
        tier !== "local" &&
        !(await confirmPaid("Užklausos pakartojimas", await planReplay(db, entry, tier)))
      )
        return;
      const result = await replay(db, entry, tier);
      setSource(entry);
      select(result.id);
      document.getElementById("debug-entries")?.scrollIntoView({ block: "start" });
    } catch (error) {
      notifyError(error instanceof Error ? error.message : "Nepavyko pakartoti.");
    } finally {
      setBusy(false);
    }
  }

  async function clear() {
    if (
      await confirm({
        title: "Išvalyti logą?",
        description: "Iš šios naršyklės bus pašalinti visi šios paskyros DI žurnalo įrašai.",
        actionLabel: "Išvalyti",
        isDestructive: true,
      })
    ) {
      await clearLog(owner).catch(() => notifyError("Nepavyko išvalyti žurnalo."));
    }
  }

  if (!entries) return null;
  if (!entries.length) return <p className="pb-3 text-sm text-muted-foreground">Įrašų dar nėra.</p>;
  return (
    <div id="debug-entries" className="min-w-0">
      <ol className="divide-y border-y" aria-label="DI užklausos">
        {entries.map((entry) => {
          const open = selected === entry.id;
          const original = entry.replayOf
            ? (entries.find((e) => e.id === entry.replayOf) ??
              (source?.id === entry.replayOf ? source : undefined))
            : undefined;
          return (
            <li key={entry.id}>
              <button
                type="button"
                aria-expanded={open}
                onClick={() => select(open ? "" : entry.id)}
                className="group flex w-full cursor-pointer items-center justify-between gap-2 rounded-md py-3 text-left text-sm hover:bg-muted/50"
              >
                <Summary entry={entry} />
              </button>
              {open && (
                <EntryDetails
                  entry={entry}
                  original={original}
                  busy={busy}
                  onReplay={(tier) => void run(entry, tier)}
                />
              )}
            </li>
          );
        })}
      </ol>
      <ActionButton
        className="mt-2 text-destructive"
        variant="ghost"
        onClick={clear}
        disabledReason={busy ? "Palaukite, kol baigsis pakartojimas" : null}
      >
        <Trash2Icon /> Išvalyti logą
      </ActionButton>
    </div>
  );
}

export function DebugLog() {
  const [open, setOpen] = useState(false);
  const { appOwner } = useEvolu();
  return (
    <Card className="min-w-0 gap-2 px-4 py-2 lg:col-span-2">
      <div className="flex items-center">
        <h2 className="min-w-0 flex-1">
          <button
            type="button"
            aria-expanded={open}
            onClick={() => setOpen(!open)}
            className="group flex min-h-11 w-full cursor-pointer items-center gap-2 text-base font-semibold"
          >
            <ChevronDownIcon className="size-4 -rotate-90 group-aria-expanded:rotate-0" />
            AI debug log
          </button>
        </h2>
        <InfoTip text="10 paskutinių DI užklausų šioje naršyklėje. Jos nesinchronizuojamos ir nepatenka į kopijas. Įraše gali būti privačių duomenų. Prieš siunčiant pakartojimą į API, matysite modelį ir kainą. Idėja nesikeičia." />
      </div>
      {open && <Entries key={appOwner.id} />}
    </Card>
  );
}
