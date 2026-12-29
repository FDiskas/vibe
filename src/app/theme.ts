import { useEffect, useSyncExternalStore } from "react";
import type { Theme } from "@/features/settings/setting-store";
import { LOCAL_KEYS } from "@/lib/local-keys";
import { useLocalValue, writeLocal } from "@/lib/local-store";

const darkQuery = window.matchMedia("(prefers-color-scheme: dark)");
const THEME_COLORS = { light: "#ffffff", dark: "#0a0a0a" } as const;

const subscribeToSystem = (listener: () => void): (() => void) => {
  darkQuery.addEventListener("change", listener);
  return () => darkQuery.removeEventListener("change", listener);
};

/** A copy on this device sets the colours before the database opens. */
export const rememberTheme = (theme: Theme): void => {
  if (localStorage.getItem(LOCAL_KEYS.theme) !== theme) writeLocal(LOCAL_KEYS.theme, theme);
};

export const useResolvedTheme = (): "light" | "dark" => {
  const stored = useLocalValue(LOCAL_KEYS.theme);
  const isSystemDark = useSyncExternalStore(subscribeToSystem, () => darkQuery.matches);
  if (stored === "light" || stored === "dark") return stored;
  return isSystemDark ? "dark" : "light";
};

export const useApplyTheme = (): void => {
  const theme = useResolvedTheme();
  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
    document.documentElement.style.colorScheme = theme;
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute("content", THEME_COLORS[theme]);
  }, [theme]);
};
