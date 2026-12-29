import { notifySuccess } from "./notify";

export const notifyDownloaded = (fileName: string): void =>
  notifySuccess(`Atsisiųsta: ${fileName}`);

export const downloadBlob = (blob: Blob, fileName: string): void => {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  // The browser needs the address until it has started the download.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  notifyDownloaded(fileName);
};
