import { useEffect, useMemo, useSyncExternalStore } from "react";
import type { IdeaId } from "@/db/schema";

export const SETTINGS_TABS = ["ai", "data", "stats"] as const;
export type SettingsTab = (typeof SETTINGS_TABS)[number];

export type Route =
  | { readonly page: "board"; readonly ideaId: IdeaId | null }
  | { readonly page: "archive" }
  | { readonly page: "settings"; readonly tab: SettingsTab };

const NAVIGATION_EVENT = "vibe:navigate";

export const boardPath = "/";
export const archivePath = "/archyvas";
/** The address of earlier versions, which old links and bookmarks still hold. */
const OLD_ARCHIVE_PAGE = "archive";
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
  if (`/${page}` === archivePath || page === OLD_ARCHIVE_PAGE) return { page: "archive" };
  return {
    page: "board",
    ideaId: page === "idea" && value ? (value as IdeaId) : null,
  };
};

/** The address that the app itself uses for a route. */
const pathOf = (route: Route): string => {
  switch (route.page) {
    case "settings":
      return settingsPath(route.tab);
    case "archive":
      return archivePath;
    case "board":
      return route.ideaId ? ideaPath(route.ideaId) : boardPath;
  }
};

/** An old link can still name a status or a section after the idea. It opens the idea itself. */
export const canonicalPath = (pathname: string): string => pathOf(parseRoute(pathname));

export const navigate = (path: string): void => {
  if (path === location.pathname) return;
  history.pushState(null, "", path);
  window.dispatchEvent(new Event(NAVIGATION_EVENT));
};

export const replaceHash = (hash: string): void => {
  history.replaceState(null, "", location.pathname + location.search + hash);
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

export const useHash = (): string => useSyncExternalStore(subscribe, () => location.hash);

export const useRoute = (): Route => {
  const pathname = useSyncExternalStore(subscribe, () => location.pathname);
  useEffect(() => {
    const path = canonicalPath(pathname);
    if (path === pathname) return;
    history.replaceState(null, "", path + location.search + location.hash);
    window.dispatchEvent(new Event(NAVIGATION_EVENT));
  }, [pathname]);
  return useMemo(() => parseRoute(pathname), [pathname]);
};
