import { useMemo } from "react";
import { cn } from "cn";
import { renderInlineMarkdown, renderUnlinkedMarkdown } from "./render-markdown";

interface InlineMarkdownProps {
  readonly markdown: string;
  readonly className?: string;
}

/** Text with bold, italic, code and links that fits where only words may stand. */
export const InlineMarkdown = ({ markdown, className }: InlineMarkdownProps) => {
  const html = useMemo(() => renderInlineMarkdown(markdown), [markdown]);
  return (
    <span className={cn("markdown-inline", className)} dangerouslySetInnerHTML={{ __html: html }} />
  );
};

/** The same inside a link or a button. A link in the text keeps only its words. */
export const UnlinkedMarkdown = ({ markdown, className }: InlineMarkdownProps) => {
  const html = useMemo(() => renderUnlinkedMarkdown(markdown), [markdown]);
  return (
    <span className={cn("markdown-inline", className)} dangerouslySetInnerHTML={{ __html: html }} />
  );
};
