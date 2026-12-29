import { DownloadProgress } from "./model-files";
import { useRunningDownloads } from "./model-download";

/**
 * The running downloads, once for the whole view, because many buttons can wait for one model.
 * An open dialog covers the page, so it shows the bar too.
 */
export const DownloadBar = () => {
  const models = useRunningDownloads();
  if (models.length === 0) return null;
  return (
    <aside
      aria-label="Modelių atsisiuntimas"
      className="grid shrink-0 gap-3 border-b bg-background px-4 py-3"
    >
      {models.map((model) => (
        <DownloadProgress key={model.id} model={model} />
      ))}
    </aside>
  );
};
