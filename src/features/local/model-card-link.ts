import { settingsPath } from "@/app/router";

export const modelCardHash = (id: string): string => `#model-${encodeURIComponent(id)}`;

/** The place in Settings that shows the download of one model. */
export const modelCardPath = (id: string): string => `${settingsPath("ai")}${modelCardHash(id)}`;
