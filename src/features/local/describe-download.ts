import { formatBytes } from "@/lib/format";
import type { Download } from "./download-store";

const MS_PER_SECOND = 1000;
const SECONDS_PER_MINUTE = 60;
const MINUTES_PER_HOUR = 60;
/** The size of a model is an estimate, so only the end of the download may say 100 %. */
const MOST_BEFORE_END = 99;

export const percentOf = ({
  model,
  phase,
  loadedBytes,
}: Pick<Download, "model" | "phase" | "loadedBytes">): number =>
  phase === "checking" || phase === "finished"
    ? 100
    : Math.min(MOST_BEFORE_END, Math.floor((loadedBytes / model.downloadBytes) * 100));

export const describeShare = (download: Download): string => `${percentOf(download)} %`;

export const describeRemaining = (milliseconds: number): string => {
  const minutes = Math.ceil(milliseconds / MS_PER_SECOND / SECONDS_PER_MINUTE);
  if (minutes <= 1) return "liko iki 1 min.";
  if (minutes < MINUTES_PER_HOUR) return `liko ~${minutes} min.`;
  return `liko ~${Math.floor(minutes / MINUTES_PER_HOUR)} val. ${minutes % MINUTES_PER_HOUR} min.`;
};

const describeSpeed = ({ model, loadedBytes, bytesPerSecond }: Download): string => {
  if (!bytesPerSecond) return "Laukiama duomenų…";
  const missingBytes = Math.max(0, model.downloadBytes - loadedBytes);
  const remaining = describeRemaining((missingBytes / bytesPerSecond) * MS_PER_SECOND);
  return `${formatBytes(bytesPerSecond)}/s · ${remaining}`;
};

/** The second line of the card: what happens now. */
export const describeActivity = (download: Download): string => {
  switch (download.phase) {
    case "queued":
      return "Eilėje: pirma baigsis kitas atsisiuntimas";
    case "downloading":
      return describeSpeed(download);
    case "reconnecting":
      return "Ryšys nutrūko, bandoma iš naujo…";
    case "offline":
      return "Nėra interneto. Tęsis savaime";
    case "checking":
      return "Tikrinama, ar veikia šiame įrenginyje…";
    case "finished":
      return "Modelis paruoštas naudoti";
    case "stopped":
      return "Atsisiuntimas sustojo";
  }
};

export const describeAmount = ({ model, loadedBytes }: Download): string =>
  `${formatBytes(Math.min(loadedBytes, model.downloadBytes))} iš ${formatBytes(model.downloadBytes)}`;

/** The few words that fit next to the name in the chip. */
export const describeBriefly = (download: Download): string => {
  switch (download.phase) {
    case "queued":
      return "eilėje";
    case "downloading":
    case "checking":
      return describeShare(download);
    case "reconnecting":
    case "offline":
      return `nėra ryšio · ${describeShare(download)}`;
    case "finished":
      return "paruoštas";
    case "stopped":
      return "sustojo";
  }
};

/** Why a job cannot use the model yet, or null when the download does not run. */
export const describeBlocker = (download: Download): string | null => {
  switch (download.phase) {
    case "finished":
    case "stopped":
      return null;
    case "queued":
      return `Modelis atsisiunčiamas: ${describeShare(download)}, laukia eilėje`;
    default:
      return `Modelis atsisiunčiamas: ${describeShare(download)}`;
  }
};
