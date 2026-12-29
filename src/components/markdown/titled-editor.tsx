import type { ComponentProps } from "react";
import { MarkdownEditor } from "./markdown-editor";

/** An editor with its label above it. Screen readers get the label from the editor itself. */
export const TitledEditor = (props: ComponentProps<typeof MarkdownEditor>) => (
  <div className="grid min-w-0 gap-2">
    <p aria-hidden className="text-sm leading-snug font-medium">
      {props.label}
    </p>
    <MarkdownEditor {...props} />
  </div>
);
