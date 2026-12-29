import { EditorContent, useEditor } from "@tiptap/react";
import { useEffect, useMemo, useRef } from "react";
import { cn } from "cn";
import { createEditorExtensions } from "./editor-extensions";
import { EditorToolbar } from "./editor-toolbar";

interface MarkdownEditorProps {
  readonly label: string;
  readonly value: string;
  readonly onChange: (markdown: string) => void;
  readonly placeholder?: string;
  /** Turns on attaching: receives pasted, dropped and picked image files. */
  readonly onFiles?: ((files: File[]) => void) | undefined;
  readonly className?: string;
}

const imagesOf = (data: DataTransfer | null): File[] =>
  [...(data?.files ?? [])].filter(({ type }) => type.startsWith("image/"));

export const MarkdownEditor = ({
  label,
  value,
  onChange,
  placeholder = "",
  onFiles,
  className,
}: MarkdownEditorProps) => {
  const extensions = useMemo(() => createEditorExtensions(placeholder), [placeholder]);
  const lastValue = useRef(value);
  const fileInput = useRef<HTMLInputElement>(null);
  const latest = useRef({ onChange, onFiles });
  useEffect(() => {
    latest.current = { onChange, onFiles };
  });

  const takeFiles = (data: DataTransfer | null): boolean => {
    const files = imagesOf(data);
    // Documents put a picture of the text next to the text itself. The text is wanted then.
    if (files.length === 0 || data?.types.includes("text/html") || !latest.current.onFiles)
      return false;
    latest.current.onFiles(files);
    return true;
  };

  const editor = useEditor({
    extensions,
    content: value,
    contentType: "markdown",
    editorProps: {
      attributes: {
        class: "tiptap markdown min-h-24 px-3 py-2 outline-none",
        role: "textbox",
        "aria-multiline": "true",
        "aria-label": label,
      },
      handlePaste: (_view, event) => takeFiles(event.clipboardData),
      handleDrop: (_view, event) => takeFiles(event.dataTransfer),
    },
    onUpdate: ({ editor: current }) => {
      const markdown = current.isEmpty ? "" : current.getMarkdown().trim();
      lastValue.current = markdown;
      latest.current.onChange(markdown);
    },
  });

  useEffect(() => {
    // Only a change from outside, such as a cleared draft, may replace the text under the cursor.
    if (value === lastValue.current) return;
    lastValue.current = value;
    editor.commands.setContent(value, {
      contentType: "markdown",
      emitUpdate: false,
    });
  }, [editor, value]);

  return (
    <div
      className={cn(
        "min-w-0 rounded-md border bg-background shadow-xs focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/50",
        className,
      )}
    >
      <EditorToolbar editor={editor} onAttach={onFiles && (() => fileInput.current?.click())} />
      <EditorContent editor={editor} className="max-h-[50vh] overflow-y-auto" />
      {onFiles && (
        <input
          ref={fileInput}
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
      )}
    </div>
  );
};
