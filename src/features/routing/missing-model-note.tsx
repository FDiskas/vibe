import type { LocalModel } from "@/features/local/local-model";
import { useDownload } from "@/features/local/model-download";
import { formatBytes } from "@/lib/format";

/** Says before the click that the job first asks for a download. */
export const MissingModelNote = ({ model }: { readonly model: LocalModel }) => {
  const download = useDownload(model.id);
  return (
    <small className="text-muted-foreground">
      {download
        ? `Modelis ${model.name} dar atsisiunčiamas. Darbas prasidės, kai jis bus paruoštas.`
        : `Modelis ${model.name} neatsisiųstas (${formatBytes(model.downloadBytes)}). Paspaudus pirma paklausime sutikimo.`}
    </small>
  );
};
