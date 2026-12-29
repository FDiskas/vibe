import { usePartialBytes } from "@/features/local/installs";
import type { LocalModel } from "@/features/local/local-model";
import { formatBytes } from "@/lib/format";

/** Says before the click that the job first asks for a download. */
export const MissingModelNote = ({ model }: { readonly model: LocalModel }) => {
  const partial = usePartialBytes(model.id);
  const size = formatBytes(model.downloadBytes);
  return (
    <small className="text-muted-foreground">
      {partial > 0
        ? `Modelis ${model.name} atsisiųstas ne visas (${formatBytes(partial)} iš ${size}).`
        : `Modelis ${model.name} neatsisiųstas (${size}).`}{" "}
      Paspaudus pirma paklausime sutikimo.
    </small>
  );
};
