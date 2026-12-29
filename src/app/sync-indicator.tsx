import {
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

/** The states that need no words: all is well, or will be in a moment. */
const QUIET_STATES = new Set<SyncType>(["Synced", "Syncing"]);

/** Leads to the statistics. It uses words only while something differs from the usual state. */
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
            {!QUIET_STATES.has(sync) && (
              <span className="hidden sm:inline">{SYNC_LABELS[sync]}</span>
            )}
          </Link>
        </Button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
};
