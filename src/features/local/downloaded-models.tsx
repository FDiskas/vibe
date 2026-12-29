import { SettingsBlock } from "@/features/settings/settings-block";
import { formatBytes } from "@/lib/format";
import { isRunning, useDownloads } from "./download-store";
import { partialBytes, useInstalls } from "./installs";
import { describeStored } from "./known-models";
import { DeleteModelButton } from "./model-files";

/** Gigabytes on the device stay in sight, also while the other model settings are hidden. */
export const DownloadedModels = () => {
  const installs = useInstalls();
  const downloads = useDownloads();
  const stored = [...(installs ?? [])]
    // The card or the chip tells about a running download, and its bytes still change.
    .filter(([id]) => !isRunning(downloads.get(id) ?? { phase: "finished" }))
    .map(([id, bytes]) => ({
      model: describeStored(id),
      bytes: bytes || partialBytes(id),
      isUnfinished: bytes === 0,
    }))
    .filter(({ bytes }) => bytes > 0);
  if (stored.length === 0) return null;
  const total = stored.reduce((sum, { bytes }) => sum + bytes, 0);
  return (
    <SettingsBlock title={`Atsisiųsti modeliai · ${formatBytes(total)}`}>
      <ul className="divide-y">
        {stored.map(({ model, bytes, isUnfinished }) => (
          <li
            key={model.id}
            className="flex flex-wrap items-center justify-between gap-x-2 text-sm"
          >
            <span className="min-w-0 [overflow-wrap:anywhere]">
              {model.name}
              {isUnfinished && " · atsisiųstas ne visas"}
            </span>
            <DeleteModelButton model={model} bytes={bytes} />
          </li>
        ))}
      </ul>
    </SettingsBlock>
  );
};
