import { useQuery } from "@tanstack/react-query";
import { CheckIcon } from "lucide-react";
import { useMemo } from "react";
import { Button } from "@/components/ui/button";
import type { AiCredential } from "@/features/ai/ai-request";
import { listProviderModels } from "@/features/ai/ask-provider";
import { suitableModels } from "@/features/ai/providers/suitable-models";
import { CatalogPicker } from "@/features/openrouter/catalog-picker";
import { describeError } from "@/lib/api";
import { defaultCapabilities, type ModelCapabilities } from "@/shared/providers";
import {
  LoadingRows,
  MODEL_ROW_STYLE,
  ModelDropdown,
  ModelScroll,
  TypedModel,
  type DropdownState,
} from "./model-dropdown";

const VISIBLE_MODELS = 60;
const LIST_FRESH_MS = 10 * 60 * 1000;

interface ModelPickerProps {
  readonly credential: AiCredential;
  readonly model: string;
  readonly onPick: (model: string, capabilities: ModelCapabilities) => void;
}

/** Only an open dropdown mounts it, so the provider gets no request before that. */
const ProviderModels = ({
  credential,
  model,
  search,
  onPick,
}: ModelPickerProps & Pick<DropdownState, "search">) => {
  const { data, isFetching, error } = useQuery({
    queryKey: ["models", credential],
    queryFn: () => listProviderModels(credential),
    staleTime: LIST_FRESH_MS,
  });
  const matches = useMemo(() => {
    const words = search.toLowerCase().split(/\s+/);
    return suitableModels(credential.provider, data ?? [])
      .filter(({ id, label }) =>
        words.every((word) => `${id} ${label}`.toLowerCase().includes(word)),
      )
      .slice(0, VISIBLE_MODELS);
  }, [credential.provider, data, search]);
  const isKnown = matches.some(({ id }) => id === search);
  return (
    <>
      <p className="px-1 pt-2 text-xs text-muted-foreground">
        {credential.provider === "custom"
          ? "Paslauga nepraneša modelių galimybių. Vaizdų kūrimo ir garso modeliai nerodomi."
          : "Rodomi modeliai, kurie supranta tekstą ir vaizdus bei grąžina struktūruotus atsakymus."}
      </p>
      <ModelScroll>
        {search && !isKnown && (
          <TypedModel
            id={search}
            onPick={() => onPick(search, defaultCapabilities(credential.provider, search))}
          />
        )}
        {isFetching && <LoadingRows />}
        {error && (
          <p role="alert" className="p-2 text-sm break-words text-muted-foreground">
            Sąrašo gauti nepavyko, tad įrašykite ID ranka. {describeError(error).message}
          </p>
        )}
        {matches.map(({ id, label, capabilities }) => (
          <Button
            key={id}
            variant="ghost"
            className={MODEL_ROW_STYLE}
            onClick={() => onPick(id, capabilities)}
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
      </ModelScroll>
    </>
  );
};

/** OpenRouter has a public catalog with prices. Every other provider only names its models. */
export const ModelPicker = ({ credential, model, onPick }: ModelPickerProps) =>
  credential.provider === "openrouter" ? (
    <CatalogPicker model={model} onPick={onPick} />
  ) : (
    <ModelDropdown model={model}>
      {({ search, close }) => (
        <ProviderModels
          credential={credential}
          model={model}
          search={search}
          onPick={(id, capabilities) => {
            onPick(id, capabilities);
            close();
          }}
        />
      )}
    </ModelDropdown>
  );
