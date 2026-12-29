import { DownloadIcon, Trash2Icon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatBytes, formatPercent } from "@/lib/format";
import { notifySuccess } from "@/lib/notify";
import { removeModel, useInstalls } from "./installs";
import type { LocalModel } from "./local-model";
import { ensureDownloaded, useDownload } from "./model-download";

/** The progress of one download, with a way to stop it. */
export const DownloadProgress = ({ model }: { readonly model: LocalModel }) => {
  const download = useDownload(model.id);
  if (!download) return null;
  const { loadedBytes, isChecking, cancel } = download;
  const share = Math.min(1, loadedBytes / model.downloadBytes);
  return (
    <div className="grid w-full min-w-0 gap-1">
      <progress
        aria-label={`Atsisiunčiamas ${model.name}`}
        className="w-full accent-primary"
        {...(!isChecking && { value: share })}
      />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span role="status" className="text-xs text-muted-foreground tabular-nums">
          {isChecking
            ? `Tikrinama, ar „${model.name}“ pasileidžia šiame įrenginyje…`
            : `${model.name}: atsisiųsta ${formatBytes(loadedBytes)} iš maždaug ${formatBytes(model.downloadBytes)} (${formatPercent(share)})`}
        </span>
        <Button type="button" variant="outline" onClick={cancel}>
          Atšaukti
        </Button>
      </div>
    </div>
  );
};

interface ModelFilesProps {
  readonly model: LocalModel;
  readonly canDownload: boolean;
}

/** Downloads or deletes the files of one model. */
export const ModelFiles = ({ model, canDownload }: ModelFilesProps) => {
  const installs = useInstalls();
  const download = useDownload(model.id);
  if (download) return <p className="text-sm text-muted-foreground">Atsisiunčiamas…</p>;
  const bytes = installs?.get(model.id);
  const remove = async (): Promise<void> => {
    await removeModel(model);
    notifySuccess(`Modelis „${model.name}“ pašalintas`, {
      ...(bytes && { description: `Atlaisvinta ${formatBytes(bytes)}.` }),
    });
  };
  return (
    <div className="flex flex-wrap items-center gap-2">
      {!bytes && canDownload && (
        <Button type="button" variant="outline" onClick={() => ensureDownloaded(model)}>
          <DownloadIcon aria-hidden />
          {bytes === 0 ? "Tęsti atsisiuntimą" : "Atsisiųsti"} ({formatBytes(model.downloadBytes)})
        </Button>
      )}
      {bytes !== undefined && (
        <Button type="button" variant="ghost" onClick={remove}>
          <Trash2Icon aria-hidden />
          {bytes ? `Pašalinti iš įrenginio (${formatBytes(bytes)})` : "Pašalinti atsisiųstą dalį"}
        </Button>
      )}
    </div>
  );
};
