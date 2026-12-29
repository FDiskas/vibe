import type { App } from "@/db/evolu";

/** Removes every account, cached file and local value of this device, and starts again. */
export const deleteAllLocalData = async (app: App): Promise<void> => {
  for (const { id } of app.appOwners.get()) {
    const removed = await app.remove(id);
    if (!removed.ok) throw new Error(removed.error.type);
  }
  localStorage.clear();
  sessionStorage.clear();
  const names = await caches.keys();
  await Promise.all(names.map((name) => caches.delete(name)));
  location.replace("/");
};
