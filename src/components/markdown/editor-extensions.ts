import type { JSONContent } from "@tiptap/core";
import { Heading } from "@tiptap/extension-heading";
import { Paragraph } from "@tiptap/extension-paragraph";
import { Placeholder } from "@tiptap/extension-placeholder";
import { TableKit } from "@tiptap/extension-table";
import { TextAlign } from "@tiptap/extension-text-align";
import { Markdown } from "@tiptap/markdown";
import StarterKit from "@tiptap/starter-kit";

const ALIGNED_BLOCKS = ["paragraph", "heading"];
const SAVED_ALIGNMENTS = new Set(["center", "right"]);
const MARK_TAGS: Record<string, string> = {
  bold: "strong",
  italic: "em",
  strike: "s",
  code: "code",
};

const escapeHtml = (text: string): string =>
  text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

const inlineToHtml = (node: JSONContent): string => {
  if (node.type === "hardBreak") return "<br>";
  return (node.marks ?? []).reduce(
    (html, { type, attrs }) => {
      if (type === "link") return `<a href="${escapeHtml(String(attrs?.href ?? ""))}">${html}</a>`;
      const tag = MARK_TAGS[type];
      return tag ? `<${tag}>${html}</${tag}>` : html;
    },
    escapeHtml(node.text ?? ""),
  );
};

/** Markdown has no aligned paragraph, so such a block is saved as one line of HTML. */
export const alignedBlockToHtml = (node: JSONContent): string | null => {
  const alignment: unknown = node.attrs?.textAlign;
  if (typeof alignment !== "string" || !SAVED_ALIGNMENTS.has(alignment)) return null;
  const tag = node.type === "heading" ? `h${node.attrs?.level ?? 2}` : "p";
  return `<${tag} align="${alignment}">${(node.content ?? []).map(inlineToHtml).join("")}</${tag}>`;
};

const AlignFromHtml = TextAlign.extend({
  addGlobalAttributes() {
    return [
      {
        types: ALIGNED_BLOCKS,
        attributes: {
          textAlign: {
            default: null,
            parseHTML: (element) => element.style.textAlign || element.getAttribute("align"),
            renderHTML: ({ textAlign }) =>
              SAVED_ALIGNMENTS.has(textAlign) ? { style: `text-align: ${textAlign}` } : {},
          },
        },
      },
    ];
  },
});

const AlignedParagraph = Paragraph.extend({
  renderMarkdown: (node, helpers) =>
    alignedBlockToHtml(node) ?? helpers.renderChildren(node.content ?? []),
});

const AlignedHeading = Heading.extend({
  renderMarkdown: (node, helpers) =>
    alignedBlockToHtml(node) ??
    `${"#".repeat(node.attrs?.level ?? 2)} ${helpers.renderChildren(node.content ?? [])}`,
});

export const createEditorExtensions = (placeholder: string) => [
  StarterKit.configure({
    underline: false,
    paragraph: false,
    heading: false,
    link: { openOnClick: false, defaultProtocol: "https" },
  }),
  AlignedParagraph,
  AlignedHeading.configure({ levels: [1, 2, 3, 4] }),
  AlignFromHtml.configure({ types: ALIGNED_BLOCKS }),
  TableKit.configure({ table: { resizable: false } }),
  Placeholder.configure({ placeholder }),
  Markdown,
];
