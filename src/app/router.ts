import { useMemo, useSyncExternalStore } from "react";
import type { IdeaId } from "@/db/schema";

export const SETTINGS_TABS = ["ai", "data", "stats", "appearance"] as const;
export type SettingsTab = (typeof SETTINGS_TABS)[number];

export type Route =
  | { readonly page: "board"; readonly ideaId: IdeaId | null }
  | { readonly page: "settings"; readonly tab: SettingsTab };

const NAVIGATION_EVENT = "vibe:navigate";

export const boardPath = "/";
export const ideaPath = (id: IdeaId): string => `/idea/${id}`;
export const settingsPath = (tab: SettingsTab): string => `/settings/${tab}`;

export const parseRoute = (pathname: string): Route => {
  const [page, value] = pathname.split("/").filter(Boolean);
  if (page === "settings") {
    return {
      page: "settings",
      tab: SETTINGS_TABS.find((tab) => tab === value) ?? "ai",
    };
  }
  return {
    page: "board",
    ideaId: page === "idea" && value ? (value as IdeaId) : null,
  };
};

export const navigate = (path: string): void => {
  if (path === location.pathname) return;
  history.pushState(null, "", path);
  window.dispatchEvent(new Event(NAVIGATION_EVENT));
};

const subscribe = (listener: () => void): (() => void) => {
  window.addEventListener("popstate", listener);
  window.addEventListener(NAVIGATION_EVENT, listener);
  return () => {
    window.removeEventListener("popstate", listener);
    window.removeEventListener(NAVIGATION_EVENT, listener);
  };
};

export const useRoute = (): Route => {
  const pathname = useSyncExternalStore(subscribe, () => location.pathname);
  return useMemo(() => parseRoute(pathname), [pathname]);
};
