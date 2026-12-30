import {
  CloudAlertIcon,
  CloudCheckIcon,
  CloudOffIcon,
  HardDriveIcon,
  RefreshCwIcon,
  type LucideIcon,
} from "lucide-react";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { SYNC_LABELS, useSyncType, type SyncType } from "@/features/stats/use-sync-info";
import { HEADER_ITEM } from "./header-item";
import { Link } from "./link";
import { settingsPath } from "./router";

const SYNC_ICONS: Record<SyncType, LucideIcon> = {
  NoRelays: HardDriveIcon,
  Syncing: RefreshCwIcon,
  Synced: CloudCheckIcon,
  Disconnected: CloudOffIcon,
  Error: CloudAlertIcon,
};

/** Short enough for a phone. The tooltip and the statistics hold the whole sentence. */
const SYNC_WORDS: Record<SyncType, string> = {
  NoRelays: "Vietoje",
  Syncing: "Siunčia",
  Synced: "Įrašyta",
  Disconnected: "Neprisijungta",
  Error: "Klaida",
};

/** Leads to the statistics. */
export const SyncIndicator = () => {
  const sync = useSyncType();
  const Icon = SYNC_ICONS[sync];
  const label = `${SYNC_WORDS[sync]}: ${SYNC_LABELS[sync]} – atverti statistiką`;
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button variant="ghost" className={cn("text-muted-foreground", HEADER_ITEM)} asChild>
          <Link href={settingsPath("stats")} aria-label={label} data-sync={sync}>
            <Icon />
            {SYNC_WORDS[sync]}
          </Link>
        </Button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
};
