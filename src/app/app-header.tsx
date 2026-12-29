import { ArrowLeftIcon, LightbulbIcon, SettingsIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { JobQueueButton } from "@/features/jobs/job-queue";
import { StopAllJobsButton } from "@/features/jobs/stop-all-jobs";
import { DownloadChip } from "@/features/local/download-chip";
import { Link } from "./link";
import { boardPath, settingsPath, type Route } from "./router";
import { SyncIndicator } from "./sync-indicator";

export const AppHeader = ({ page }: Pick<Route, "page">) => (
  <header className="flex min-h-14 items-center gap-1 border-b px-4 pt-[env(safe-area-inset-top)]">
    {page !== "board" ? (
      <Button variant="ghost" asChild>
        <Link href={boardPath}>
          <ArrowLeftIcon />
          Lenta
        </Link>
      </Button>
    ) : (
      <h1 className="flex items-center gap-2 text-base font-semibold">
        <LightbulbIcon className="size-5 text-primary" aria-hidden />
        Vibe idėjos
      </h1>
    )}
    <div className="ml-auto flex items-center gap-1">
      <DownloadChip />
      <JobQueueButton />
      <StopAllJobsButton />
      <SyncIndicator />
      {page !== "settings" && (
        <Button variant="ghost" size="icon" asChild>
          <Link href={settingsPath("ai")} aria-label="Nustatymai">
            <SettingsIcon />
          </Link>
        </Button>
      )}
    </div>
  </header>
);
