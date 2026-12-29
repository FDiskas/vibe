import { QueryClientProvider } from "@tanstack/react-query";
import { Suspense } from "react";
import { PromptDialogs } from "@/components/prompt-dialogs";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { EvoluAppProvider, type App } from "@/db/evolu";
import { AttachDialog } from "@/features/attachments/attach-dialog";
import { queryClient } from "@/lib/api";
import type { PublicConfig } from "@/shared/api-contract";
import { AppShell, BoardSkeleton } from "./app-shell";
import { DatabaseAlert } from "./database-alert";
import { ErrorBoundary } from "./error-boundary";
import { PublicConfigContext } from "./public-config";
import { useApplyTheme } from "./theme";
import { WelcomePage } from "./welcome-page";

interface AppRootProps {
  readonly app: Promise<App>;
  readonly config: PublicConfig;
}

const TOOLTIP_DELAY_MS = 400;

export const AppRoot = ({ app, config }: AppRootProps) => {
  useApplyTheme();
  return (
    <PublicConfigContext value={config}>
      <QueryClientProvider client={queryClient}>
        <TooltipProvider delayDuration={TOOLTIP_DELAY_MS}>
          <DatabaseAlert />
          <ErrorBoundary>
            <Suspense fallback={<BoardSkeleton />}>
              <EvoluAppProvider value={app} withoutAppOwner={<WelcomePage />}>
                <AppShell />
              </EvoluAppProvider>
            </Suspense>
          </ErrorBoundary>
          <PromptDialogs />
          <AttachDialog />
          <Toaster position="bottom-center" />
        </TooltipProvider>
      </QueryClientProvider>
    </PublicConfigContext>
  );
};
