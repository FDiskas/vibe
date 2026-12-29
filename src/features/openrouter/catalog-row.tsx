import { CheckIcon, EyeIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { isFreeModel } from "@/features/costs/prices";
import { MODEL_ROW_STYLE } from "@/features/settings/model-dropdown";
import type { CatalogModel } from "./catalog";
import {
  describeContext,
  describeDollarPrices,
  describeEuroPrices,
  describeLimits,
} from "./price-text";

interface CatalogRowProps {
  readonly model: CatalogModel;
  readonly isSelected: boolean;
  readonly eurPerUsd: number;
  readonly onPick: () => void;
}

const priceLines = ({ id, price }: CatalogModel, eurPerUsd: number): string[] => {
  if (isFreeModel(id)) return ["0 € / 1M žetonų"];
  if (!price) return ["Kaina priklauso nuo parinkto modelio"];
  return [describeDollarPrices([price]), describeEuroPrices([price], eurPerUsd)];
};

export const CatalogRow = ({ model, isSelected, eurPerUsd, onPick }: CatalogRowProps) => {
  const { id, name, contextLength, limits, capabilities } = model;
  const facts = [
    ...priceLines(model, eurPerUsd),
    ...(contextLength ? [describeContext(contextLength)] : []),
    ...(limits ? [describeLimits(limits)] : []),
  ];
  return (
    <Button
      variant="ghost"
      className={MODEL_ROW_STYLE}
      aria-current={isSelected}
      data-model-id={id}
      onClick={onPick}
    >
      <CheckIcon className={isSelected ? "" : "invisible"} />
      <span className="grid min-w-0 flex-1 gap-0.5 [overflow-wrap:anywhere]">
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
          {name}
          {isFreeModel(id) && <Badge variant="secondary">:free</Badge>}
          {capabilities.vision && (
            <Badge variant="outline">
              <EyeIcon aria-hidden />
              Vaizdai
            </Badge>
          )}
        </span>
        <span className="text-xs text-muted-foreground">{id}</span>
        <span className="text-xs font-normal text-muted-foreground tabular-nums">
          {facts.join(" · ")}
        </span>
      </span>
    </Button>
  );
};
