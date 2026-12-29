import { FileWarningIcon, ImageDownIcon, ImageIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { formatBytes } from "@/lib/format";
import { createPromptStore } from "@/lib/prompt-store";
import { ATTACHMENT_WARNING_BYTES, IMAGE_MAX_DIMENSION } from "@/shared/limits";
import { canResize, readImageSize, resizeImage } from "./image-tools";

type Choice = "resize" | "original" | "cancel";

interface AttachQuestion {
  readonly file: File;
  readonly isResizable: boolean;
}

const attachPrompt = createPromptStore<AttachQuestion, Choice>();

const isOversized = async (file: File): Promise<boolean> => {
  const size = await readImageSize(file);
  return size !== null && Math.max(size.width, size.height) > IMAGE_MAX_DIMENSION;
};

const toWebpName = (name: string): string => `${name.replace(/\.[^.]+$/, "")}.webp`;

/** Asks about large files. Returns the file to store, or null when the user cancels. */
export const prepareFile = async (file: File): Promise<File | null> => {
  const isResizable = canResize(file.type);
  const isLarge = file.size > ATTACHMENT_WARNING_BYTES;
  if (!isLarge && !(isResizable && (await isOversized(file)))) return file;
  const choice = await attachPrompt.ask({ file, isResizable });
  if (choice === "cancel") return null;
  if (choice === "original") return file;
  const resized = await resizeImage(file, IMAGE_MAX_DIMENSION);
  return new File([resized], toWebpName(file.name), { type: resized.type });
};

export const AttachDialog = () => {
  const pending = attachPrompt.usePending();
  if (!pending) return null;
  const { question, answer } = pending;
  const { file, isResizable } = question;
  return (
    <Dialog open onOpenChange={(isOpen) => !isOpen && answer("cancel")}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileWarningIcon className="size-5" />
            Didelis failas
          </DialogTitle>
          <DialogDescription className="break-words">
            „{file.name}“ užima {formatBytes(file.size)}. Jis bus saugomas ir sinchronizuojamas
            visuose įrenginiuose.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={() => answer("original")}>
            <ImageIcon />
            Palikti originalą
          </Button>
          {isResizable && (
            <Button onClick={() => answer("resize")}>
              <ImageDownIcon />
              Sumažinti iki {IMAGE_MAX_DIMENSION} px
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
