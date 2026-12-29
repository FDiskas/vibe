import { useQuery } from "@tanstack/react-query";
import { CheckIcon, ChevronsUpDownIcon, PencilIcon } from "lucide-react";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Skeleton } from "@/components/ui/skeleton";
import type { AiCredential } from "@/features/ai/ai-request";
import { listProviderModels } from "@/features/ai/ask-provider";
import { suitableModels } from "@/features/ai/providers/suitable-models";
import { describeError } from "@/lib/api";
import { defaultCapabilities, type ModelCapabilities } from "@/shared/providers";

const VISIBLE_MODELS = 60;
const LIST_FRESH_MS = 10 * 60 * 1000;

interface ModelPickerProps {
  readonly credential: AiCredential;
  readonly model: string;
  readonly onPick: (model: string, capabilities: ModelCapabilities) => void;
}

/** Lists the models of the provider. Typed text works as a model id, so a missing list never blocks. */
export const ModelPicker = ({ credential, model, onPick }: ModelPickerProps) => {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState("");
  const { data, isFetching, error } = useQuery({
    queryKey: ["models", credential],
    queryFn: () => listProviderModels(credential),
    enabled: isOpen,
    staleTime: LIST_FRESH_MS,
  });
  const typed = search.trim();
  const matches = useMemo(() => {
    const words = typed.toLowerCase().split(/\s+/);
    return suitableModels(credential.provider, data ?? [])
      .filter(({ id, label }) =>
        words.every((word) => `${id} ${label}`.toLowerCase().includes(word)),
      )
      .slice(0, VISIBLE_MODELS);
  }, [credential.provider, data, typed]);
  const isKnown = matches.some(({ id }) => id === typed);

  const pick = (id: string, capabilities: ModelCapabilities): void => {
    onPick(id, capabilities);
    setSearch("");
    setIsOpen(false);
  };

  return (
    <div className="grid min-w-0 gap-2">
      <Label id="model-label">Modelis</Label>
      <Popover open={isOpen} onOpenChange={setIsOpen}>
        <PopoverTrigger asChild>
          <Button
            variant="outline"
            aria-labelledby="model-label"
            className="min-w-0 justify-between"
          >
            <span className="-ml-1 truncate pl-1">{model || "Pasirinkite"}</span>
            <ChevronsUpDownIcon className="opacity-50" />
          </Button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-(--radix-popover-trigger-width) min-w-64 p-2">
          <Input
            aria-label="Ieškoti modelio arba įrašyti jo ID"
            placeholder="Ieškokite arba įrašykite ID"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
          <p className="px-1 pt-2 text-xs text-muted-foreground">
            {credential.provider === "custom"
              ? "Paslauga nepraneša modelių galimybių. Vaizdų kūrimo ir garso modeliai nerodomi."
              : "Rodomi modeliai, kurie supranta tekstą ir vaizdus bei grąžina struktūruotus atsakymus."}
          </p>
          <ScrollArea className="mt-2 h-64">
            <div className="grid">
              {typed && !isKnown && (
                <Button
                  variant="ghost"
                  className="h-auto min-h-11 justify-start text-left whitespace-normal"
                  onClick={() => pick(typed, defaultCapabilities(credential.provider, typed))}
                >
                  <PencilIcon />
                  <span className="min-w-0 break-all">Naudoti „{typed}“</span>
                </Button>
              )}
              {isFetching && [1, 2, 3].map((row) => <Skeleton key={row} className="m-1 h-9" />)}
              {error && (
                <p role="alert" className="p-2 text-sm break-words text-muted-foreground">
                  Sąrašo gauti nepavyko, tad įrašykite ID ranka. {describeError(error).message}
                </p>
              )}
              {matches.map(({ id, label, capabilities }) => (
                <Button
                  key={id}
                  variant="ghost"
                  className="h-auto min-h-11 justify-start text-left whitespace-normal"
                  onClick={() => pick(id, capabilities)}
                >
                  <CheckIcon className={id === model ? "" : "invisible"} />
                  <span className="grid min-w-0 break-words">
                    {label}
                    {label !== id && (
                      <span className="text-xs break-all text-muted-foreground">{id}</span>
                    )}
                  </span>
                </Button>
              ))}
            </div>
          </ScrollArea>
        </PopoverContent>
      </Popover>
    </div>
  );
};
