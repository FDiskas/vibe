import { RotateCcwIcon } from "lucide-react";
import { useState } from "react";
import { Disclosure } from "@/components/disclosure";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { SettingsBlock } from "@/features/settings/settings-block";
import { formatBytes } from "@/lib/format";
import { embeddingModel } from "./curated-models";
import { DeviceDetails } from "./device-details";
import type { DeviceInfo } from "./device-info";
import { useDownloadNotes } from "./download-notes";
import { useDownloads } from "./download-store";
import { partialBytes, useInstalls } from "./installs";
import { describeStored, findModel } from "./known-models";
import { LocalModelPicker } from "./local-model-picker";
import type { LocalModel } from "./local-model";
import { chooseModel } from "./model-choice";
import { ModelDetails } from "./model-details";
import { ModelFiles } from "./model-files";
import { useDevice } from "./use-device";
import { useActiveModelId, useModelHealth } from "./use-local-model";

interface ActiveModelProps {
  readonly model: LocalModel;
  readonly device: DeviceInfo;
}

const ActiveModel = ({ model, device }: ActiveModelProps) => {
  const installs = useInstalls();
  const health = useModelHealth();
  // A note of the download tells the same failure, with its own button for another attempt.
  const failure = useDownloadNotes()[model.id] ? undefined : health.failures[model.id];
  return (
    <div className="grid min-w-0 gap-2">
      <ModelDetails
        model={model}
        device={device}
        isInstalled={Boolean(installs?.get(model.id))}
        failure={failure}
      />
      {failure && (
        <Button
          type="button"
          variant="outline"
          className="justify-self-start"
          onClick={() => chooseModel(model)}
        >
          <RotateCcwIcon aria-hidden />
          Leisti bandyti iš naujo
        </Button>
      )}
      <ModelFiles model={model} canDownload />
    </div>
  );
};

const OtherModels = ({ activeId }: { readonly activeId: string | null }) => {
  const installs = useInstalls();
  const downloads = useDownloads();
  const notes = useDownloadNotes();
  const [isOpen, setIsOpen] = useState(false);
  // A model that waits for its turn, or that failed at once, has no files yet.
  const ids = new Set([...(installs?.keys() ?? []), ...downloads.keys(), ...Object.keys(notes)]);
  const others = [...ids]
    .filter((id) => id !== activeId && id !== embeddingModel.id)
    .map((id) => ({ id, bytes: installs?.get(id) ?? 0 }));
  if (others.length === 0) return null;
  const total = others.reduce((sum, { id, bytes }) => sum + (bytes || partialBytes(id)), 0);
  return (
    <Disclosure
      title={`Kiti modeliai įrenginyje · ${others.length} · ${formatBytes(total)}`}
      open={isOpen || others.some(({ id, bytes }) => bytes === 0 || notes[id])}
      // A list that opened for a download stays open after it, so its result does not hide.
      onToggle={({ currentTarget }) => setIsOpen(currentTarget.open)}
    >
      <ul className="divide-y">
        {others.map(({ id, bytes }) => {
          const model = describeStored(id);
          return (
            <li key={id} className="grid min-w-0 gap-1 py-2 text-sm">
              <span className="font-medium [overflow-wrap:anywhere]">{model.name}</span>
              <div className="flex flex-wrap items-center gap-2">
                {bytes > 0 && !notes[id] && findModel(id) && (
                  <Button type="button" variant="outline" onClick={() => chooseModel(model)}>
                    Naudoti
                  </Button>
                )}
                <ModelFiles model={model} canDownload={false} />
              </div>
            </li>
          );
        })}
      </ul>
    </Disclosure>
  );
};

const EmbeddingModel = ({ canDownload }: { readonly canDownload: boolean }) => (
  <div className="grid min-w-0 gap-1 border-t pt-3 text-sm">
    <span className="font-medium">Sakinių palyginimo modelis (embedding)</span>
    <span className="text-muted-foreground [overflow-wrap:anywhere]">
      {embeddingModel.name} · {embeddingModel.note}. Jis tik randa susijusius sprendimus ir
      neatsakinėja.
    </span>
    <ModelFiles model={embeddingModel} canDownload={canDownload} />
  </div>
);

export const ModelSettings = () => {
  const device = useDevice();
  const activeId = useActiveModelId();
  const active = activeId === null ? undefined : findModel(activeId);
  return (
    <SettingsBlock
      title="Šio įrenginio modeliai"
      info="Modeliai atsisiunčiami iš „Hugging Face“ ir lieka tik šioje naršyklėje. Pasirinkimas galioja tik šiame įrenginyje. Atsisiuntę galėsite dirbti ir be interneto."
    >
      {device ? (
        <>
          {device.blocker && (
            <p role="status" className="text-sm">
              Lokalūs modeliai neveikia: {device.blocker}. „Auto“ naudos pigų API.
            </p>
          )}
          <LocalModelPicker device={device} active={active} onPick={chooseModel} />
          {active && <ActiveModel model={active} device={device} />}
          <OtherModels activeId={activeId} />
          <EmbeddingModel canDownload={device.blocker === null} />
          <DeviceDetails device={device} />
        </>
      ) : (
        <Skeleton className="h-24" />
      )}
    </SettingsBlock>
  );
};
