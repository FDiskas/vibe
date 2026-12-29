import { ImagePlusIcon } from "lucide-react";
import { useRef } from "react";
import { ATTACH_BUTTON, FileInput } from "@/components/file-input";
import { IconButton } from "@/components/icon-button";

interface AttachButtonProps {
  readonly label: string;
  readonly onFiles: (files: ReadonlyArray<File>) => void;
}

/** Adds images where no editor is open. */
export const AttachButton = ({ label, onFiles }: AttachButtonProps) => {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <IconButton
        {...ATTACH_BUTTON}
        label={label}
        icon={<ImagePlusIcon />}
        onClick={() => input.current?.click()}
      />
      <FileInput ref={input} onFiles={onFiles} />
    </>
  );
};
