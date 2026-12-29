import { RotateCcwIcon } from "lucide-react";
import { useState } from "react";
import { ActionButton } from "@/components/action-button";
import { CopyButton, CopyIconButton } from "@/components/copy-button";
import { Disclosure } from "@/components/disclosure";
import { euro } from "@/features/costs/ledger";
import { DERIVED_COST_NOTE, describeThinking, describeTokens } from "@/features/costs/token-text";
import { TIERS, tiers, type Tier } from "@/features/routing/route";
import { formatBytes } from "@/lib/format";
import type { DebugEntry } from "./entry";

function Block({ label, text }: { label: string; text: string }) {
  return (
    <div className="min-w-0">
      <div className="flex items-center justify-between gap-1">
        <h4 className="text-sm font-medium">{label}</h4>
        <CopyIconButton text={text} label={"Kopijuoti · " + label} />
      </div>
      <pre
        aria-label={label}
        className="max-h-72 overflow-auto rounded-md border bg-muted/50 p-3 font-mono text-xs leading-relaxed whitespace-pre-wrap [overflow-wrap:anywhere]"
      >
        {text}
      </pre>
    </div>
  );
}

const validation = {
  valid: "Atitinka schemą",
  invalid: "Netinkamas atsakymas",
  "not-checked": "Netikrinta",
};

function Answer({ entry, label }: { entry: DebugEntry; label: string }) {
  const { usage, thinking, response, rawResponse } = entry;
  return (
    <div className="min-w-0 space-y-2 border-t pt-3">
      <p className="font-medium">
        {tiers[entry.tier]} · {entry.provider} / {entry.model}
      </p>
      <p className="text-xs tabular-nums">
        {euro(entry.cost)}
        {usage?.inputDerived && entry.cost !== null && ` (${DERIVED_COST_NOTE})`} ·{" "}
        {entry.durationMs} ms · {validation[entry.validation]}
      </p>
      {usage && (
        <p className="text-xs text-muted-foreground tabular-nums">{describeTokens(usage)}</p>
      )}
      {thinking && (
        <p className="text-xs text-muted-foreground tabular-nums">{describeThinking(thinking)}</p>
      )}
      {entry.routeReason && <p>Pakopa parinkta · {entry.routeReason}</p>}
      {entry.nextReason && (
        <p className="rounded-md bg-warning p-2 text-warning-foreground">
          Taisytina · {entry.nextReason}
        </p>
      )}
      {entry.dropped && (
        <div>
          <p>Atmesta kaip klaidinga:</p>
          <ul className="list-disc pl-4 [overflow-wrap:anywhere]">
            {entry.dropped.map((part) => (
              <li key={part}>{part}</li>
            ))}
          </ul>
        </div>
      )}
      {entry.error && <p className="whitespace-pre-wrap text-destructive">{entry.error}</p>}
      <Block label={label} text={response || rawResponse} />
      {response && rawResponse && rawResponse !== response && (
        <Disclosure title="Visas tiekėjo atsakymas">
          <Block label="HTTP atsakymas" text={rawResponse} />
        </Disclosure>
      )}
    </div>
  );
}

interface Props {
  entry: DebugEntry;
  original?: DebugEntry | undefined;
  busy: boolean;
  onReplay: (tier: Tier) => void;
}

export function EntryDetails({ entry, original, busy, onReplay }: Props) {
  const [tier, setTier] = useState(entry.tier);
  const { prompt } = entry;
  return (
    <div className="grid min-w-0 grid-cols-1 gap-3 pb-5 text-sm [overflow-wrap:anywhere]">
      {entry.ideaId && <p className="text-xs text-muted-foreground">ID · {entry.ideaId}</p>}
      <div className="grid min-w-0 grid-cols-1 gap-x-4 md:grid-cols-2">
        <Block label="Sistema" text={prompt.system} />
        <Block label="Naudotojas" text={prompt.user} />
      </div>
      {prompt.sentences && entry.tier === "local" && (
        <Block
          label="Vektorių įvestys"
          text={prompt.sentences.map((s) => "query: " + s).join("\n")}
        />
      )}
      {prompt.images.map((image) => (
        <p key={image.attachmentId} className="font-mono text-xs">
          {image.attachmentId} · {image.mimeType} · {formatBytes(image.byteSize)}
        </p>
      ))}
      <div className="flex flex-wrap items-center gap-2">
        <CopyButton
          variant="outline"
          label="Kopijuoti debug įrašą"
          text={JSON.stringify(entry, null, 2)}
        />
        <select
          aria-label="Pakartojimo pakopa"
          value={tier}
          disabled={busy}
          className="h-11 max-w-full rounded-md border bg-background px-2 text-foreground sm:ml-auto"
          onChange={(event) => setTier(event.target.value as Tier)}
        >
          {TIERS.map((value) => (
            <option key={value} value={value}>
              {tiers[value]}
            </option>
          ))}
        </select>
        <ActionButton
          disabledReason={busy ? "Pakartojimas vykdomas" : null}
          onClick={() => onReplay(tier)}
        >
          <RotateCcwIcon className={busy ? "motion-safe:animate-spin" : ""} />
          Pakartoti
        </ActionButton>
      </div>
      <div className="grid min-w-0 grid-cols-1 gap-4 md:grid-cols-[repeat(auto-fit,minmax(min(100%,22rem),1fr))]">
        {original && <Answer entry={original} label="Pradinis atsakymas" />}
        <Answer entry={entry} label={original ? "Pakartotas atsakymas" : "Atsakymas"} />
      </div>
    </div>
  );
}
