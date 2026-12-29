import { CheckIcon, ChevronsUpDownIcon } from "lucide-react";
import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { ScrollArea } from "@/components/ui/scroll-area";
import { describeError } from "@/lib/api";
import type { DeviceInfo } from "./device-info";
import { useInstalls } from "./installs";
import type { LocalModel } from "./local-model";
import { ModelDetails } from "./model-details";
import { FIT_GROUPS, fitOf, groupByFit, type FitGroup } from "./model-fit";
import { useCatalog } from "./use-catalog";
import { useModelHealth } from "./use-local-model";

interface PickerProps {
  readonly device: DeviceInfo;
  readonly active: LocalModel | undefined;
  readonly onPick: (model: LocalModel) => void;
}

interface OptionProps extends PickerProps {
  readonly model: LocalModel;
}

const ModelOption = ({ model, device, active, onPick }: OptionProps) => {
  const installs = useInstalls();
  const { failures } = useModelHealth();
  const isActive = active?.id === model.id;
  return (
    <Button
      variant="ghost"
      aria-pressed={isActive}
      disabled={fitOf(model, device).fit === "unsupported"}
      className="h-auto min-h-11 w-full justify-start py-2 text-left whitespace-normal disabled:opacity-100"
      onClick={() => onPick(model)}
    >
      <CheckIcon className={isActive ? "self-start" : "invisible self-start"} aria-hidden />
      <span className="grid min-w-0 flex-1 gap-1">
        <span className="[overflow-wrap:anywhere]">{model.name}</span>
        <ModelDetails
          model={model}
          device={device}
          isInstalled={Boolean(installs?.get(model.id))}
          failure={failures[model.id]}
        />
      </span>
    </Button>
  );
};

const ModelGroup = ({ fit, models, ...picker }: FitGroup & PickerProps) => {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} className="min-w-0">
      <h3 id={headingId} className="px-2 pt-3 pb-1 text-xs font-medium text-muted-foreground">
        {FIT_GROUPS[fit]}
      </h3>
      {models.map((model) => (
        <ModelOption key={model.id} model={model} {...picker} />
      ))}
    </section>
  );
};

const describeCatalog = (
  search: string,
  { isLoading, pendingCount, unusableCount, hiddenCount, models }: ReturnType<typeof useCatalog>,
): string => {
  if (!search.trim())
    return "Rodomi patikrinti modeliai. Visą „Hugging Face“ katalogą rasite paieškoje.";
  if (isLoading) return "Ieškoma kataloge…";
  if (pendingCount > 0) return `Tikrinami modelių dydžiai: liko ${pendingCount}`;
  return [
    `Rasta: ${models.length}`,
    ...(hiddenCount > 0 ? [`dar ${hiddenCount} nerodoma, patikslinkite paiešką`] : []),
    ...(unusableCount > 0 ? [`be tinkamų WebGPU failų: ${unusableCount}`] : []),
  ].join(" · ");
};

const ModelList = (picker: PickerProps) => {
  const [search, setSearch] = useState("");
  const catalog = useCatalog(picker.device, search);
  return (
    <>
      <Input
        aria-label="Ieškoti lokalaus modelio"
        placeholder="Pvz., qwen, gemma, vision"
        value={search}
        onChange={(event) => setSearch(event.target.value)}
      />
      <p role="status" className="px-1 pt-2 text-xs text-muted-foreground">
        {describeCatalog(search, catalog)}
      </p>
      {catalog.error && (
        <p role="alert" className="px-1 pt-1 text-xs text-destructive [overflow-wrap:anywhere]">
          Katalogo gauti nepavyko, todėl rodomi tik patikrinti modeliai.{" "}
          {describeError(catalog.error).message}
        </p>
      )}
      <ScrollArea className="h-80 max-h-[50dvh] [&_[data-slot=scroll-area-viewport]>div]:block!">
        {groupByFit(catalog.models, picker.device).map((group) => (
          <ModelGroup key={group.fit} {...group} {...picker} />
        ))}
      </ScrollArea>
    </>
  );
};

/** Every model stays selectable except one that this device cannot run at all. */
export const LocalModelPicker = ({ device, active, onPick }: PickerProps) => {
  const [isOpen, setIsOpen] = useState(false);
  const labelId = useId();
  const pick = (model: LocalModel): void => {
    onPick(model);
    setIsOpen(false);
  };
  return (
    <div className="grid min-w-0 gap-2">
      <Label id={labelId}>Lokalus modelis</Label>
      <Popover open={isOpen} onOpenChange={setIsOpen}>
        <PopoverTrigger asChild>
          <Button
            variant="outline"
            aria-label={`Lokalus modelis: ${active?.name ?? "nepasirinktas"}`}
            className="min-w-0 justify-between"
          >
            <span className="-ml-1 truncate pl-1">{active?.name ?? "Pasirinkite"}</span>
            <ChevronsUpDownIcon className="opacity-50" aria-hidden />
          </Button>
        </PopoverTrigger>
        <PopoverContent
          align="start"
          className="w-(--radix-popover-trigger-width) max-w-[calc(100vw-1.5rem)] min-w-64 p-2"
        >
          <ModelList device={device} active={active} onPick={pick} />
        </PopoverContent>
      </Popover>
    </div>
  );
};
