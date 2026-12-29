import { useQuery } from "@tanstack/react-query";
import { PlayIcon, RotateCcwIcon, Trash2Icon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatBytes } from "@/lib/format";
import { isDownloadingSomewhere } from "./download-lock";
import { CLOSED_APP, type DownloadNote } from "./download-notes";
import { refreshInstalls, useInstalls, usePartialBytes } from "./installs";
import { nameLocalModel } from "./known-models";
import type { LocalModel } from "./local-model";
import { deleteModel, downloadModel } from "./model-download";
import { useActiveModelId } from "./use-local-model";

const LOOK_AGAIN_MS = 5000;

/** Another tab can hold the download that looks interrupted here. Undefined until it is known. */
const useIsElsewhere = (id: string): boolean | undefined =>
  useQuery({
    queryKey: ["model-download-elsewhere", id],
    queryFn: async () => {
      const isElsewhere = await isDownloadingSomewhere(id);
      await refreshInstalls();
      return isElsewhere;
    },
    refetchInterval: ({ state }) => (state.data === false ? false : LOOK_AGAIN_MS),
    networkMode: "always",
    staleTime: 0,
    gcTime: 0,
  }).data;

interface StoppedDownloadProps {
  readonly model: LocalModel;
  /** Missing for a download that an earlier version of the app left unfinished. */
  readonly note: DownloadNote | null;
  /** Called after a press that replaces these buttons with other ones. */
  readonly onReplaced: () => void;
}

/** Says what happened and what is left on the device, and offers to go on or to delete it. */
export const StoppedDownload = ({ model, note, onReplaced }: StoppedDownloadProps) => {
  const partial = usePartialBytes(model.id);
  const installed = useInstalls()?.get(model.id) ?? 0;
  const isElsewhere = useIsElsewhere(model.id);
  const activeId = useActiveModelId();
  if (isElsewhere === undefined) return null;
  if (isElsewhere) return <p className="text-sm">Atsisiunčiama kitame lange.</p>;

  const stored = installed || partial;
  const canContinue = partial > 0 && note?.reason !== "failed";
  const resume = (): void => {
    void downloadModel(model);
    onReplaced();
  };
  const remove = async (): Promise<void> => {
    await deleteModel(model);
    onReplaced();
  };
  return (
    <div className="grid min-w-0 gap-2 text-sm">
      <p className="[overflow-wrap:anywhere]">
        {note?.message ?? CLOSED_APP}
        {partial > 0 &&
          ` Įrenginyje liko ${formatBytes(partial)} iš ${formatBytes(model.downloadBytes)}.`}
        {note?.replacedBy &&
          note.replacedBy === activeId &&
          ` Toliau naudojamas „${nameLocalModel(activeId)}“.`}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="outline" onClick={resume}>
          {canContinue ? <PlayIcon aria-hidden /> : <RotateCcwIcon aria-hidden />}
          {canContinue ? "Tęsti" : "Bandyti dar kartą"}
        </Button>
        <Button type="button" variant="ghost" onClick={remove}>
          <Trash2Icon aria-hidden />
          {stored > 0 ? `Ištrinti (${formatBytes(stored)})` : "Nerodyti"}
        </Button>
      </div>
    </div>
  );
};
