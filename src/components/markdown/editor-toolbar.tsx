import type { Editor } from "@tiptap/core";
import { useEditorState } from "@tiptap/react";
import {
  AlignCenterIcon,
  AlignLeftIcon,
  AlignRightIcon,
  BoldIcon,
  CodeIcon,
  EllipsisIcon,
  Heading2Icon,
  Heading3Icon,
  ItalicIcon,
  ListIcon,
  ListOrderedIcon,
  PaperclipIcon,
  QuoteIcon,
  Redo2Icon,
  StrikethroughIcon,
  TableIcon,
  Undo2Icon,
  type LucideIcon,
} from "lucide-react";
import { useState } from "react";
import { ATTACH_BUTTON } from "@/components/file-input";
import { IconButton } from "@/components/icon-button";

interface ToolbarItem {
  readonly label: string;
  readonly icon: LucideIcon;
  readonly isActive?: (editor: Editor) => boolean;
  readonly isDisabled?: (editor: Editor) => boolean;
  readonly run: (editor: Editor) => void;
}

const isInTable = (editor: Editor): boolean => editor.isActive("table");

/** Table cells keep their alignment as a cell attribute, and other blocks as a text style. */
const align = (editor: Editor, alignment: "left" | "center" | "right"): void => {
  const value = alignment === "left" ? null : alignment;
  if (isInTable(editor)) editor.chain().focus().setCellAttribute("align", value).run();
  else if (value === null) editor.chain().focus().unsetTextAlign().run();
  else editor.chain().focus().setTextAlign(value).run();
};

const isAligned = (editor: Editor, alignment: string): boolean =>
  editor.isActive({ textAlign: alignment }) || editor.isActive({ align: alignment });

const toggleTable = (editor: Editor): void => {
  if (isInTable(editor)) editor.chain().focus().deleteTable().run();
  else editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run();
};

/** Enough for most notes. The rest opens with one button, so a small editor stays small. */
const BASIC_LABELS = new Set(["Pusjuodis", "Kursyvas", "Sąrašas"]);

const TOOLBAR_ITEMS: ReadonlyArray<ToolbarItem> = [
  {
    label: "Pusjuodis",
    icon: BoldIcon,
    isActive: (editor) => editor.isActive("bold"),
    run: (editor) => editor.chain().focus().toggleBold().run(),
  },
  {
    label: "Kursyvas",
    icon: ItalicIcon,
    isActive: (editor) => editor.isActive("italic"),
    run: (editor) => editor.chain().focus().toggleItalic().run(),
  },
  {
    label: "Perbrauktas",
    icon: StrikethroughIcon,
    isActive: (editor) => editor.isActive("strike"),
    run: (editor) => editor.chain().focus().toggleStrike().run(),
  },
  {
    label: "Antraštė",
    icon: Heading2Icon,
    isActive: (editor) => editor.isActive("heading", { level: 2 }),
    run: (editor) => editor.chain().focus().toggleHeading({ level: 2 }).run(),
  },
  {
    label: "Mažesnė antraštė",
    icon: Heading3Icon,
    isActive: (editor) => editor.isActive("heading", { level: 3 }),
    run: (editor) => editor.chain().focus().toggleHeading({ level: 3 }).run(),
  },
  {
    label: "Sąrašas",
    icon: ListIcon,
    isActive: (editor) => editor.isActive("bulletList"),
    run: (editor) => editor.chain().focus().toggleBulletList().run(),
  },
  {
    label: "Numeruotas sąrašas",
    icon: ListOrderedIcon,
    isActive: (editor) => editor.isActive("orderedList"),
    run: (editor) => editor.chain().focus().toggleOrderedList().run(),
  },
  {
    label: "Citata",
    icon: QuoteIcon,
    isActive: (editor) => editor.isActive("blockquote"),
    run: (editor) => editor.chain().focus().toggleBlockquote().run(),
  },
  {
    label: "Kodas",
    icon: CodeIcon,
    isActive: (editor) => editor.isActive("code"),
    run: (editor) => editor.chain().focus().toggleCode().run(),
  },
  { label: "Lentelė", icon: TableIcon, isActive: isInTable, run: toggleTable },
  {
    label: "Lygiuoti kairėje",
    icon: AlignLeftIcon,
    run: (editor) => align(editor, "left"),
  },
  {
    label: "Centruoti",
    icon: AlignCenterIcon,
    isActive: (editor) => isAligned(editor, "center"),
    run: (editor) => align(editor, isAligned(editor, "center") ? "left" : "center"),
  },
  {
    label: "Lygiuoti dešinėje",
    icon: AlignRightIcon,
    isActive: (editor) => isAligned(editor, "right"),
    run: (editor) => align(editor, isAligned(editor, "right") ? "left" : "right"),
  },
  {
    label: "Grąžinti atgal",
    icon: Undo2Icon,
    isDisabled: (editor) => !editor.can().undo(),
    run: (editor) => editor.chain().focus().undo().run(),
  },
  {
    label: "Pakartoti",
    icon: Redo2Icon,
    isDisabled: (editor) => !editor.can().redo(),
    run: (editor) => editor.chain().focus().redo().run(),
  },
];

interface EditorToolbarProps {
  readonly editor: Editor;
  readonly onAttach?: (() => void) | undefined;
}

export const EditorToolbar = ({ editor, onAttach }: EditorToolbarProps) => {
  const [isExpanded, setIsExpanded] = useState(false);
  const states = useEditorState({
    editor,
    selector: ({ editor: current }) =>
      TOOLBAR_ITEMS.map(({ isActive, isDisabled }) => ({
        isActive: isActive?.(current) ?? false,
        isDisabled: isDisabled?.(current) ?? false,
      })),
  });
  return (
    <div
      role="toolbar"
      aria-label="Teksto formatavimas"
      className="flex w-full flex-wrap border-b p-1"
    >
      {onAttach && (
        <IconButton
          {...ATTACH_BUTTON}
          label="Pridėti vaizdą"
          icon={<PaperclipIcon />}
          onClick={onAttach}
        />
      )}
      {TOOLBAR_ITEMS.map(
        ({ label, icon: Icon, isActive, run }, index) =>
          (isExpanded || BASIC_LABELS.has(label)) && (
            <IconButton
              key={label}
              label={label}
              icon={<Icon />}
              variant={states[index]?.isActive ? "secondary" : "ghost"}
              aria-pressed={isActive ? states[index]?.isActive : undefined}
              disabled={states[index]?.isDisabled}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => run(editor)}
            />
          ),
      )}
      <IconButton
        label={isExpanded ? "Mažiau formatavimo" : "Daugiau formatavimo"}
        icon={<EllipsisIcon />}
        className="text-muted-foreground"
        aria-expanded={isExpanded}
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => setIsExpanded(!isExpanded)}
      />
    </div>
  );
};
