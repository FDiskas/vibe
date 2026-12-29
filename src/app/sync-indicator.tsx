import {
  ChartColumnIcon,
  CloudAlertIcon,
  CloudCheckIcon,
  CloudOffIcon,
  HardDriveIcon,
  RefreshCwIcon,
  type LucideIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { SYNC_LABELS, useSyncType, type SyncType } from "@/features/stats/use-sync-info";
import { Link } from "./link";
import { settingsPath } from "./router";

const SYNC_ICONS: Record<SyncType, LucideIcon> = {
  NoRelays: HardDriveIcon,
  Syncing: RefreshCwIcon,
  Synced: CloudCheckIcon,
  Disconnected: CloudOffIcon,
  Error: CloudAlertIcon,
};

/** Shows the sync state and leads to the statistics, where the details are. */
export const SyncIndicator = () => {
  const sync = useSyncType();
  const Icon = SYNC_ICONS[sync];
  const label = `${SYNC_LABELS[sync]} – atverti statistiką`;
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button variant="ghost" className="text-muted-foreground" asChild>
          <Link href={settingsPath("stats")} aria-label={label} data-sync={sync}>
            <Icon />
            <span className="hidden sm:inline">{SYNC_LABELS[sync]}</span>
            <ChartColumnIcon />
          </Link>
        </Button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
};
