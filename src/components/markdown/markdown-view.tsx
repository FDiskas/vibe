import { useMemo } from "react";
import { cn } from "cn";
import { renderMarkdown } from "./render-markdown";

interface MarkdownViewProps {
  readonly markdown: string;
  readonly className?: string;
}

export const MarkdownView = ({ markdown, className }: MarkdownViewProps) => {
  const html = useMemo(() => renderMarkdown(markdown), [markdown]);
  return <div className={cn("markdown", className)} dangerouslySetInnerHTML={{ __html: html }} />;
};
