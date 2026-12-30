import DOMPurify from "dompurify";
import { marked } from "marked";
import { useMemo } from "react";
import { cn } from "cn";
import { MARKDOWN_OPTIONS } from "./markdown-options";

const purifier = DOMPurify(window);
purifier.addHook("afterSanitizeAttributes", (node) => {
  if (node.tagName !== "A") return;
  node.setAttribute("target", "_blank");
  node.setAttribute("rel", "noopener noreferrer");
});

/** Inline styles could cover the page, and forms could collect text, so neither may come from content. */
const PURIFY_OPTIONS = {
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

export const renderMarkdown = (markdown: string): string =>
  purifier.sanitize(marked.parse(markdown, { async: false, ...MARKDOWN_OPTIONS }), PURIFY_OPTIONS);

interface MarkdownViewProps {
  readonly markdown: string;
  readonly className?: string;
}

export const MarkdownView = ({ markdown, className }: MarkdownViewProps) => {
  const html = useMemo(() => renderMarkdown(markdown), [markdown]);
  return <div className={cn("markdown", className)} dangerouslySetInnerHTML={{ __html: html }} />;
};
