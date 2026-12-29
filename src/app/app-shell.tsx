import { Suspense, useEffect } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { useEvoluApp } from "@/db/evolu";
import { AutomationHost } from "@/features/automation/automation-host";
import { ArchivePage } from "@/features/board/archive-page";
import { BoardPage } from "@/features/board/board-page";
import { IdeaDialog } from "@/features/idea/idea-dialog";
import { JobSupervisor } from "@/features/jobs/stop-all-jobs";
import { describeJoinError, joinAccount } from "@/features/pairing/join-account";
import { takePendingCode } from "@/features/pairing/pending-code";
import { useSettings } from "@/features/settings/setting-store";
import { PriceRecorder } from "@/features/openrouter/price-recorder";
import { SettingsPage } from "@/features/settings/settings-page";
import { confirm } from "@/lib/confirm";
import { notifyError } from "@/lib/notify";
import { DownloadAnnouncer } from "@/features/local/download-announcer";
import { IDEA_STATUSES } from "@/shared/statuses";
import { AppHeader } from "./app-header";
import { useRoute, type Route } from "./router";
import { rememberTheme } from "./theme";

export const BoardSkeleton = () => (
  <div role="status" aria-label="Įkeliama" className="flex h-dvh flex-col overflow-hidden">
    <div className="flex h-14 items-center justify-between border-b px-4">
      <Skeleton className="h-6 w-32" />
      <Skeleton className="size-11" />
    </div>
    <div className="flex flex-1 gap-4 p-4">
      {IDEA_STATUSES.map((status) => (
        <Skeleton key={status} className="h-full w-full shrink-0 md:w-auto md:flex-1" />
      ))}
    </div>
  </div>
);

/** The next start shows the theme of the open account before its data loads. */
const useRememberedTheme = (): void => {
  const { theme } = useSettings();
  useEffect(() => rememberTheme(theme), [theme]);
};

/** This browser already has an account, so a scanned link opens another one only after a question. */
const useScannedCode = (): void => {
  const app = useEvoluApp();
  useEffect(() => {
    const code = takePendingCode();
    if (!code) return;
    const join = async (): Promise<void> => {
      const isConfirmed = await confirm({
        title: "Atverti nuskaitytą paskyrą?",
        description:
          "Dabartinės paskyros idėjos liks šiame įrenginyje. Grįšite į jas per „Duomenys“.",
        actionLabel: "Atverti",
      });
      if (isConfirmed) await joinAccount(app, code);
    };
    join().catch((error: unknown) => notifyError(describeJoinError(error)));
  }, [app]);
};

const Page = ({ route }: { readonly route: Route }) => {
  switch (route.page) {
    case "settings":
      return <SettingsPage tab={route.tab} />;
    case "archive":
      return <ArchivePage />;
    case "board":
      return <BoardPage />;
  }
};

export const AppShell = () => {
  const route = useRoute();
  useRememberedTheme();
  useScannedCode();
  return (
    <div className="flex h-dvh flex-col overflow-hidden">
      <AppHeader page={route.page} />
      <Suspense fallback={<Skeleton className="m-3 flex-1" />}>
        <Page route={route} />
      </Suspense>
      {route.page === "board" && route.ideaId && (
        <Suspense fallback={null}>
          <IdeaDialog ideaId={route.ideaId} />
        </Suspense>
      )}
      <DownloadAnnouncer />
      <JobSupervisor />
      <AutomationHost />
      <PriceRecorder />
    </div>
  );
};
