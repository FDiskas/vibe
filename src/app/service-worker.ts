import { toast } from "sonner";
import { queryClient } from "@/lib/api";
import { UPDATE_CHECK_INTERVAL_MS } from "@/shared/limits";

const isBusy = (): boolean => queryClient.isMutating() > 0;

/** Unsent text is safe in drafts. An AI job ends first, because a new worker does not know its request. */
const reloadWhenFree = (): void => {
  if (!isBusy()) {
    location.reload();
    return;
  }
  toast("Yra nauja versija", {
    duration: Number.POSITIVE_INFINITY,
    description: "Ji įsijungs pasibaigus DI darbams.",
    action: { label: "Atnaujinti dabar", onClick: () => location.reload() },
  });
  const unsubscribe = queryClient.getMutationCache().subscribe(() => {
    if (isBusy()) return;
    unsubscribe();
    location.reload();
  });
};

/** Every deployment has a new service worker. Open tabs find it without a manual reload. */
export const registerServiceWorker = async (): Promise<void> => {
  if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
  // The first installation also takes control, but the page is already up to date then.
  let isUpdate = navigator.serviceWorker.controller !== null;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (isUpdate) reloadWhenFree();
    isUpdate = true;
  });
  const registration = await navigator.serviceWorker.register("/sw.js", {
    // The worker file is always checked. Its scripts have a new name in each build.
    updateViaCache: "imports",
  });
  const check = (): void => {
    // A failed check only means there is no network now, and the next check repeats it.
    if (navigator.onLine) registration.update().catch(() => undefined);
  };
  setInterval(check, UPDATE_CHECK_INTERVAL_MS);
  window.addEventListener("online", check);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") check();
  });
};
