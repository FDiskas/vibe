import type { Ref } from "react";

/** Marks the button that opens the file list, so that code can give it the focus. */
export const ATTACH_BUTTON = { "data-attach-button": "" } as const;
export const ATTACH_BUTTON_SELECTOR = "[data-attach-button]";

interface FileInputProps {
  readonly ref: Ref<HTMLInputElement>;
  readonly onFiles: (files: File[]) => void;
}

/** The hidden control behind a button that adds images. The same file can be picked again. */
export const FileInput = ({ ref, onFiles }: FileInputProps) => (
  <input
    ref={ref}
    type="file"
    accept="image/*"
    multiple
    hidden
    aria-hidden
    tabIndex={-1}
    onChange={(event) => {
      onFiles([...(event.target.files ?? [])]);
      event.target.value = "";
    }}
  />
);
