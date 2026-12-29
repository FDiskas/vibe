import { notifyInfo, notifyWithUndo } from "@/lib/notify";

export const notifyDuplicates = (fileNames: ReadonlyArray<string>): void =>
  notifyInfo(fileNames.length === 1 ? "Šis vaizdas jau pridėtas" : "Šie vaizdai jau pridėti", {
    description: fileNames.map((name) => `„${name}“`).join(", "),
  });

export const notifyRemoved = (undo: () => void): (() => void) =>
  notifyWithUndo("Vaizdas pašalintas", undo);
