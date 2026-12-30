import { CircleCheckIcon, DownloadIcon, Trash2Icon } from "lucide-react";
import { useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { formatBytes } from "@/lib/format";
import { useDownloadNotes } from "./download-notes";
import { DownloadProgress } from "./download-progress";
import { dropDownload, isRunning, showCard, useDownload } from "./download-store";
import { useInstalls, usePartialBytes } from "./installs";
import type { LocalModel } from "./local-model";
import { useCardFromAddress } from "@/features/settings/settings-link";
import { modelCardHash } from "./model-card-link";
import { deleteModel, ensureDownloaded } from "./model-download";
import { StoppedDownload } from "./stopped-download";

export const DeleteModelButton = ({
  model,
  bytes,
}: {
  readonly model: LocalModel;
  readonly bytes: number;
}) => (
  <Button type="button" variant="ghost" onClick={() => deleteModel(model)}>
    <Trash2Icon aria-hidden />
    Pašalinti iš įrenginio ({formatBytes(bytes)})
  </Button>
);

interface ModelFilesProps {
  readonly model: LocalModel;
  readonly canDownload: boolean;
}

interface FilesStateProps extends ModelFilesProps {
  readonly onReplaced: () => void;
}

const FilesState = ({ model, canDownload, onReplaced }: FilesStateProps) => {
  const download = useDownload(model.id);
  const note = useDownloadNotes()[model.id] ?? null;
  const bytes = useInstalls()?.get(model.id) ?? 0;
  const partial = usePartialBytes(model.id);
  if (download && isRunning(download)) {
    const cancel = (): void => {
      download.cancel();
      onReplaced();
    };
    return <DownloadProgress download={download} onCancel={cancel} />;
  }
  if (download?.phase === "finished")
    return (
      <p className="flex items-center gap-2 text-sm">
        <CircleCheckIcon className="size-4 shrink-0 text-primary" aria-hidden />
        Modelis paruoštas naudoti
      </p>
    );
  if (note || partial > 0)
    return <StoppedDownload model={model} note={note} onReplaced={onReplaced} />;
  if (bytes > 0) return <DeleteModelButton model={model} bytes={bytes} />;
  return (
    canDownload && (
      <Button type="button" variant="outline" onClick={() => ensureDownloaded(model)}>
        <DownloadIcon aria-hidden />
        Atsisiųsti ({formatBytes(model.downloadBytes)})
      </Button>
    )
  );
};

/** The files of one model in its card: their download, what stopped it, or their removal. */
export const ModelFiles = ({ model, canDownload }: ModelFilesProps) => {
  const card = useRef<HTMLDivElement>(null);
  const isStopped = useDownload(model.id)?.phase === "stopped";
  useCardFromAddress(modelCardHash(model.id), card);
  useEffect(() => showCard(model.id), [model.id]);
  useEffect(() => {
    // The card tells it from the note, so the chip has nothing more to say.
    if (isStopped) dropDownload(model.id);
  }, [isStopped, model.id]);
  return (
    <div
      ref={card}
      role="group"
      aria-label={`Modelio „${model.name}“ failai`}
      tabIndex={-1}
      className="flex min-h-13 min-w-0 flex-col justify-center rounded-md outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 [&>button]:self-start"
    >
      <FilesState
        model={model}
        canDownload={canDownload}
        // The pressed button goes away, and the keyboard must not fall back to the page start.
        onReplaced={() => card.current?.focus({ preventScroll: true })}
      />
    </div>
  );
};
