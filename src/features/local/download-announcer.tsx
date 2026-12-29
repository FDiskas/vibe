import { useAnnouncement } from "./download-store";

/** Tells a screen reader about the start and the end of a download, also while a dialog is open. */
export const DownloadAnnouncer = () => (
  <p aria-live="polite" className="sr-only" data-download-announcer>
    {useAnnouncement()}
  </p>
);
