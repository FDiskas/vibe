import { createRoot } from "react-dom/client";
import { AppRoot } from "./app/app-root";
import { loadPublicConfig } from "./app/public-config";
import { registerServiceWorker } from "./app/service-worker";
import { startEvoluApp } from "./db/evolu";
import { jobHandlers } from "./features/jobs/job-handlers";
import { registerJobHandlers } from "./features/jobs/job-execution";
import { readPairingCode } from "./features/pairing/pairing-crypto";
import { readPendingCode } from "./features/pairing/pending-code";
import { handOverOpenRouterSignIn } from "./features/settings/open-router-sign-in";

const startApp = async (): Promise<void> => {
  registerJobHandlers(jobHandlers);

  const hasPendingCode = readPendingCode();
  // An installed app gets a scanned link without a page load.
  window.addEventListener("hashchange", () => {
    if (readPairingCode(location.hash)) location.reload();
  });

  const { config, relayChanged } = await loadPublicConfig();
  const app = startEvoluApp({
    relayUrl: config.relayUrl,
    createFirstAppOwner: !hasPendingCode,
  });

  createRoot(document.getElementById("root")!).render(<AppRoot app={app} config={config} />);

  void registerServiceWorker();
  if (await relayChanged) location.reload();
};

if (!handOverOpenRouterSignIn()) await startApp();
