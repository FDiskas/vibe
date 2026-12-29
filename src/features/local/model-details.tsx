import { CircleAlertIcon, HardDriveDownloadIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { formatBytes, formatNumber } from "@/lib/format";
import type { DeviceInfo } from "./device-info";
import type { LocalModel } from "./local-model";
import { fitOf, type Fit } from "./model-fit";
import type { ModelFailure } from "./model-health";

const describeModel = (model: LocalModel): string =>
  [
    `Atsisiuntimas ${formatBytes(model.downloadBytes)}`,
    `GPU atminties reikia apie ${formatBytes(model.memoryBytes)} (įvertis)`,
    model.vision ? "supranta vaizdus" : "tik tekstas",
    model.contextTokens === null
      ? "kontekstas nežinomas"
      : `kontekstas ${formatNumber(model.contextTokens)}`,
  ].join(" · ");

const BADGE_VARIANTS: Record<Fit, "default" | "secondary" | "outline"> = {
  recommended: "default",
  works: "secondary",
  risky: "outline",
  unsupported: "outline",
};

interface ModelDetailsProps {
  readonly model: LocalModel;
  readonly device: DeviceInfo;
  readonly isInstalled: boolean;
  readonly failure: ModelFailure | undefined;
}

/** What a person needs to compare models: size, memory, abilities and the fit for this device. */
export const ModelDetails = ({ model, device, isInstalled, failure }: ModelDetailsProps) => {
  const { fit, badge, reason } = fitOf(model, device);
  return (
    <span className="grid min-w-0 gap-1 text-xs font-normal text-muted-foreground">
      <span className="flex min-w-0 flex-wrap gap-1">
        <Badge variant={BADGE_VARIANTS[fit]} className="shrink whitespace-normal">
          {badge}
        </Badge>
        {isInstalled && (
          <Badge variant="secondary">
            <HardDriveDownloadIcon aria-hidden />
            Įrenginyje
          </Badge>
        )}
        {failure && (
          <Badge variant="outline" className="shrink whitespace-normal text-destructive">
            <CircleAlertIcon aria-hidden />
            nepavyko šiame įrenginyje
          </Badge>
        )}
      </span>
      <span className="tabular-nums [overflow-wrap:anywhere]">
        {describeModel(model)}
        {model.note && ` · ${model.note}`}
      </span>
      {reason && <span className="[overflow-wrap:anywhere]">{reason}</span>}
      {failure && (
        <span className="text-destructive [overflow-wrap:anywhere]">{failure.error}</span>
      )}
    </span>
  );
};
