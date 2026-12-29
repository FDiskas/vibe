import { useMemo } from "react";
import { useAllRows } from "@/db/queries";
import { useExchangeRate } from "@/features/costs/use-exchange-rate";
import {
  LoadingRows,
  ModelDropdown,
  ModelScroll,
  TypedModel,
} from "@/features/settings/model-dropdown";
import { describeError } from "@/lib/api";
import { formatAge, formatDateTime } from "@/lib/format";
import { useNow } from "@/lib/use-now";
import { defaultCapabilities, type ModelCapabilities } from "@/shared/providers";
import type { CatalogModel } from "./catalog";
import { groupCatalog, limitGroups, recentModelIds } from "./catalog-groups";
import { CatalogRow } from "./catalog-row";
import { SelectedPrice } from "./selected-price";
import { useCatalog, type Listing } from "./use-catalog";

const VISIBLE_MODELS = 100;

interface CatalogPickerProps {
  readonly model: string;
  readonly onPick: (model: string, capabilities: ModelCapabilities) => void;
}

/** Tells how old the list is, and what to do when there is none. */
const CatalogNote = ({ catalog }: { readonly catalog: Listing<CatalogModel[]> }) => {
  const now = useNow(false);
  const { savedAt, error, isLoading } = catalog;
  if (savedAt === null) {
    if (isLoading || !error) return null;
    return (
      <p role="alert" className="p-2 text-sm text-muted-foreground [overflow-wrap:anywhere]">
        OpenRouter katalogo gauti nepavyko, o išsaugotos kopijos šiame įrenginyje nėra. Viršuje
        įrašykite modelio ID ranka, pavyzdžiui, qwen/qwen4-35b-a3b. {describeError(error).message}
      </p>
    );
  }
  const age = `${formatAge(savedAt, now)} (${formatDateTime(savedAt)})`;
  return error && !isLoading ? (
    <p role="status" className="px-1 pt-2 text-xs text-muted-foreground">
      Katalogo atnaujinti nepavyko. Rodoma kopija, išsaugota {age}.
    </p>
  ) : (
    <p className="px-1 pt-2 text-xs text-muted-foreground">Katalogas atnaujintas {age}.</p>
  );
};

interface CatalogListProps extends CatalogPickerProps {
  readonly search: string;
}

const CatalogList = ({ model: selected, search, onPick }: CatalogListProps) => {
  const catalog = useCatalog();
  const jobs = useAllRows("jobLog");
  const { eurPerUsd } = useExchangeRate();
  const recentIds = useMemo(() => recentModelIds(jobs), [jobs]);
  const groups = useMemo(
    () => groupCatalog(catalog.value ?? [], { search, recentIds }),
    [catalog.value, search, recentIds],
  );
  const total = groups.reduce((count, { models }) => count + models.length, 0);
  const isKnown = catalog.value?.some(({ id }) => id === search) ?? false;
  return (
    <>
      <CatalogNote catalog={catalog} />
      <ModelScroll>
        {search && !isKnown && (
          <TypedModel
            id={search}
            onPick={() => onPick(search, defaultCapabilities("openrouter", search))}
          />
        )}
        {catalog.isLoading && !catalog.value && <LoadingRows />}
        {limitGroups(groups, VISIBLE_MODELS).map(({ title, models }) => (
          <section key={title} className="grid grid-cols-[minmax(0,1fr)]">
            <h3 className="px-2 pt-3 pb-1 text-xs font-medium text-muted-foreground">{title}</h3>
            {models.map((model) => (
              <CatalogRow
                key={model.id}
                model={model}
                isSelected={model.id === selected}
                eurPerUsd={eurPerUsd}
                onPick={() => onPick(model.id, model.capabilities)}
              />
            ))}
          </section>
        ))}
        {total > VISIBLE_MODELS && (
          <p className="p-2 text-xs text-muted-foreground">
            Rodoma {VISIBLE_MODELS} iš {total}. Kitus rasite paieška.
          </p>
        )}
        {catalog.value && total === 0 && (
          <p className="p-2 text-sm text-muted-foreground">Kataloge tokio modelio nėra.</p>
        )}
      </ModelScroll>
    </>
  );
};

export const CatalogPicker = ({ model, onPick }: CatalogPickerProps) => (
  <div className="grid min-w-0 gap-2">
    <ModelDropdown model={model}>
      {({ search, close }) => (
        <CatalogList
          model={model}
          search={search}
          onPick={(id, capabilities) => {
            onPick(id, capabilities);
            close();
          }}
        />
      )}
    </ModelDropdown>
    {model && <SelectedPrice model={model} />}
  </div>
);
