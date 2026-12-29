import { Suspense, useEffect } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { useEvolu, useEvoluApp } from "@/db/evolu";
import { BoardPage } from "@/features/board/board-page";
import { IdeaDialog } from "@/features/idea/idea-dialog";
import { markInterruptedJobs } from "@/features/jobs/job-runner";
import { OnboardingDialog } from "@/features/onboarding/onboarding-dialog";
import { describeJoinError, joinAccount } from "@/features/pairing/join-account";
import { takePendingCode } from "@/features/pairing/pending-code";
import { useSettings } from "@/features/settings/setting-store";
import { SettingsPage } from "@/features/settings/settings-page";
import { confirm } from "@/lib/confirm";
import { toast } from "sonner";
import { AccessTokenDialog } from "./access-token-dialog";
import { AppHeader } from "./app-header";
import { useRoute } from "./router";
import { rememberTheme } from "./theme";

const SKELETON_COLUMNS = 5;

export const BoardSkeleton = () => (
  <div role="status" aria-label="Įkeliama" className="flex h-dvh flex-col overflow-hidden">
    <div className="flex h-14 items-center justify-between border-b px-3">
      <Skeleton className="h-6 w-32" />
      <Skeleton className="h-11 w-36" />
    </div>
    <div className="flex flex-1 gap-3 p-3">
      {Array.from({ length: SKELETON_COLUMNS }, (_, index) => (
        <Skeleton key={index} className="h-full w-72 shrink-0" />
      ))}
    </div>
  </div>
);

/** Keeps work that belongs to the open account running while its pages change. */
const useAccountEffects = (): void => {
  const db = useEvolu();
  const { theme } = useSettings();
  useEffect(() => rememberTheme(theme), [theme]);
  useEffect(() => void markInterruptedJobs(db), [db]);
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
    join().catch((error: unknown) => toast.error(describeJoinError(error)));
  }, [app]);
};

export const AppShell = () => {
  const route = useRoute();
  useAccountEffects();
  useScannedCode();
  return (
    <div className="flex h-dvh flex-col overflow-hidden">
      <AppHeader page={route.page} />
      <Suspense fallback={<Skeleton className="m-3 flex-1" />}>
        {route.page === "settings" ? <SettingsPage tab={route.tab} /> : <BoardPage />}
      </Suspense>
      {route.page === "board" && route.ideaId && (
        <Suspense fallback={null}>
          <IdeaDialog ideaId={route.ideaId} />
        </Suspense>
      )}
      <OnboardingDialog />
      <AccessTokenDialog page={route.page} />
    </div>
  );
};
