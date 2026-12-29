import { EditorContent, useEditor } from "@tiptap/react";
import { useEffect, useMemo, useRef } from "react";
import { cn } from "cn";
import { FileInput } from "@/components/file-input";
import { createEditorExtensions } from "./editor-extensions";
import { EditorToolbar } from "./editor-toolbar";
import { transferredFiles } from "./transferred-files";

interface MarkdownEditorProps {
  readonly label: string;
  readonly value: string;
  readonly onChange: (markdown: string) => void;
  readonly placeholder?: string;
  /** Turns on attaching: receives pasted, dropped and picked files of any type. */
  readonly onFiles?: ((files: File[]) => void) | undefined;
  readonly className?: string;
}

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
    const { onFiles: receive } = latest.current;
    const files = receive ? transferredFiles(data) : [];
    if (files.length === 0) return false;
    receive?.(files);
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
      {onFiles && <FileInput ref={fileInput} onFiles={onFiles} />}
    </div>
  );
};
