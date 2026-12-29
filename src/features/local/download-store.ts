import { createValueStore } from "@/lib/value-store";
import type { LocalModel } from "./local-model";

/** The phases of one download. The last two only tell how it ended, until the user saw it. */
export type DownloadPhase =
  "queued" | "downloading" | "reconnecting" | "offline" | "checking" | "finished" | "stopped";

export interface Download {
  readonly model: LocalModel;
  readonly phase: DownloadPhase;
  readonly loadedBytes: number;
  readonly bytesPerSecond: number | null;
  readonly cancel: () => void;
}

const store = createValueStore<ReadonlyMap<string, Download>>(new Map());

export const isRunning = ({ phase }: Pick<Download, "phase">): boolean =>
  phase !== "finished" && phase !== "stopped";

export const putDownload = (download: Download): void =>
  store.write(new Map(store.read()).set(download.model.id, download));

export const updateDownload = (id: string, change: Partial<Download>): void => {
  const current = store.read().get(id);
  if (current) putDownload({ ...current, ...change });
};

export const dropDownload = (id: string): void => {
  const others = new Map(store.read());
  if (others.delete(id)) store.write(others);
};

export const useDownload = (id: string): Download | null =>
  store.useSelected((downloads) => downloads.get(id) ?? null);

export const useDownloads = (): ReadonlyMap<string, Download> =>
  store.useSelected((downloads) => downloads);

/** Renders again only when the text changes, because many buttons can wait for one model. */
export const useDownloadText = (
  id: string,
  describe: (download: Download) => string | null,
): string | null =>
  store.useSelected((downloads) => {
    const download = downloads.get(id);
    return download ? describe(download) : null;
  });

/** What a screen reader hears: the start and the end of a download, and never each percent. */
const announcement = createValueStore("");
export const announce = announcement.write;
export const useAnnouncement = (): string => announcement.useSelected((text) => text);

/** The models whose card is on the screen. The chip leaves their progress to the card. */
const shownCards = createValueStore<ReadonlySet<string>>(new Set());

export const showCard = (id: string): (() => void) => {
  shownCards.write(new Set(shownCards.read()).add(id));
  return () => {
    const others = new Set(shownCards.read());
    others.delete(id);
    shownCards.write(others);
  };
};

export const useShownCards = (): ReadonlySet<string> => shownCards.useSelected((ids) => ids);
