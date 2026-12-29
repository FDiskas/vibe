import {
  CloudAlertIcon,
  CloudCheckIcon,
  CloudOffIcon,
  HardDriveIcon,
  RefreshCwIcon,
  type LucideIcon,
} from "lucide-react";
import { IconButton } from "@/components/icon-button";
import { SYNC_LABELS, useSyncType, type SyncType } from "@/features/stats/use-sync-info";
import { navigate, settingsPath } from "./router";

const SYNC_ICONS: Record<SyncType, LucideIcon> = {
  NoRelays: HardDriveIcon,
  Syncing: RefreshCwIcon,
  Synced: CloudCheckIcon,
  Disconnected: CloudOffIcon,
  Error: CloudAlertIcon,
};

export const SyncIndicator = () => {
  const sync = useSyncType();
  const Icon = SYNC_ICONS[sync];
  return (
    <IconButton
      label={SYNC_LABELS[sync]}
      icon={<Icon className="text-muted-foreground" />}
      data-sync={sync}
      onClick={() => navigate(settingsPath("stats"))}
    />
  );
};
