import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { SettingsBlock } from "@/features/settings/settings-block";
import { formatBytes } from "@/lib/format";
import { models, embedding } from "./models";
import { installed, removeModel, runWorker, useDevice } from "./runtime";

function Download({ id, allowed }: { id: string; allowed: boolean }) {
  const model = models[id]!;
  const [size, setSize] = useState(0);
  const [loaded, setLoaded] = useState(0);
  const [error, setError] = useState("");
  const [active, setActive] = useState<AbortController | null>(null);
  useEffect(() => {
    if (typeof caches !== "undefined") void installed(id).then(setSize);
  }, [id]);
  useEffect(() => () => active?.abort(), [active]);
  const install = async () => {
    const controller = new AbortController();
    setActive(controller);
    setLoaded(0);
    setError("");
    try {
      await runWorker(id, controller.signal, undefined, setLoaded);
      setSize(await installed(id));
    } catch (e) {
      await removeModel(id);
      if (!controller.signal.aborted) setError(e instanceof Error ? e.message : String(e));
    } finally {
      setActive(null);
    }
  };
  if (!allowed && !size) return null;
  return (
    <div className="grid min-w-0 gap-2 border-t pt-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <div className="grid min-w-0">
          <span className="font-medium">{model.name}</span>
          <span className="text-muted-foreground tabular-nums">
            {size ? formatBytes(size) : "apie " + model.mb + " MB"}
          </span>
        </div>
        {active ? (
          <Button variant="outline" onClick={() => active.abort()}>
            Atšaukti
          </Button>
        ) : size ? (
          <Button
            variant="ghost"
            onClick={async () => {
              await removeModel(id);
              setSize(0);
            }}
          >
            Pašalinti iš įrenginio
          </Button>
        ) : (
          <Button variant="outline" onClick={install}>
            Sutinku atsisiųsti
          </Button>
        )}
      </div>
      {active && (
        <>
          <progress
            className="w-full accent-primary"
            value={loaded}
            max={Math.max(loaded, model.mb * 1e6)}
          />
          <p role="status" className="text-xs">
            Atsisiųsta {formatBytes(loaded)}
          </p>
        </>
      )}
      {error && (
        <p role="alert" className="text-sm break-all text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
export function ModelSettings() {
  const { model, reason } = useDevice();
  return (
    <SettingsBlock title="Šio įrenginio modeliai">
      <p className="text-sm text-muted-foreground">
        {reason ||
          "WebGPU veikia. Modeliai iš „Hugging Face“ bus saugomi tik šioje naršyklėje. Atsisiuntę galėsite dirbti ir be interneto."}
      </p>
      {[...new Set([model, embedding, ...Object.keys(models)])].map(
        (id) =>
          id && (
            <Download key={id} id={id} allowed={!!model && (id === model || id === embedding)} />
          ),
      )}
    </SettingsBlock>
  );
}
