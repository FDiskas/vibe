import DOMPurify, { type Config } from "dompurify";
import { Marked } from "marked";
import { toInlineHtml } from "./inline-html";
import { MARKDOWN_OPTIONS } from "./markdown-options";

const blockMarked = new Marked<string, string>(MARKDOWN_OPTIONS);

const purifier = DOMPurify(window);
purifier.addHook("afterSanitizeAttributes", (node) => {
  // An unsafe address is already gone, and what is left is no link.
  if (node.tagName !== "A" || !node.hasAttribute("href")) return;
  node.setAttribute("target", "_blank");
  node.setAttribute("rel", "noopener noreferrer");
});

/** Inline styles could cover the page, and forms could collect text, so neither may come from content. */
const BLOCK_CONFIG: Config = {
  FORBID_TAGS: [
    "style",
    "form",
    "input",
    "textarea",
    "select",
    "button",
    "img",
    "video",
    "audio",
    "svg",
  ],
  FORBID_ATTR: ["style", "class", "id"],
};
const UNLINKED_TAGS = ["b", "strong", "i", "em", "s", "del", "code", "sub", "sup", "br"];
const UNLINKED_CONFIG: Config = { ALLOWED_TAGS: UNLINKED_TAGS, ALLOWED_ATTR: [] };
const INLINE_CONFIG: Config = { ALLOWED_TAGS: [...UNLINKED_TAGS, "a"], ALLOWED_ATTR: ["href"] };

export const renderMarkdown = (markdown: string): string =>
  purifier.sanitize(blockMarked.parse(markdown, { async: false }), BLOCK_CONFIG);

/** For a label, a title or a row: no element that starts a block. */
export const renderInlineMarkdown = (markdown: string): string =>
  purifier.sanitize(toInlineHtml(markdown), INLINE_CONFIG);

/** For text inside a link or a button, which cannot hold a link of its own. */
export const renderUnlinkedMarkdown = (markdown: string): string =>
  purifier.sanitize(toInlineHtml(markdown), UNLINKED_CONFIG);
