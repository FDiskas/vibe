import {
  type LucideIcon,
  MinusIcon,
  MoveVerticalIcon,
  PencilIcon,
  PlusIcon,
  TypeIcon,
} from "lucide-react";
import { memo, useState } from "react";
import { cn } from "cn";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ChangedText } from "./changed-text";
import { type BlockLabel, isChangedAsWhole, labelsOf } from "./changes";
import type { DiffBlock } from "./description-diff";
import { canCollapse, collapseWords, groupWords } from "./word-groups";

const LABEL_ICONS: Readonly<Record<BlockLabel["kind"], LucideIcon>> = {
  moved: MoveVerticalIcon,
  added: PlusIcon,
  removed: MinusIcon,
  changed: PencilIcon,
  formatting: TypeIcon,
};
const KIND_TINTS: Readonly<Record<DiffBlock["kind"], string>> = {
  same: "",
  changed: "bg-primary/10",
  added: "bg-primary/10",
  removed: "bg-destructive/10",
};
const INDENT_REM = 1;
/** Deeper lists would leave no room for the words on a phone. */
const MAX_INDENT = 4;

const BlockLabels = ({ labels }: { readonly labels: ReadonlyArray<BlockLabel> }) => (
  <div className="flex flex-wrap gap-1">
    {labels.map(({ kind, text }) => {
      const Icon = LABEL_ICONS[kind];
      return (
        <Badge key={kind} variant="secondary" className="shrink bg-background whitespace-normal">
          <Icon aria-hidden />
          {text}
        </Badge>
      );
    })}
  </div>
);

/** One paragraph of the diff. Long unchanged stretches wait behind a button. */
export const DiffBlockRow = memo(({ block }: { readonly block: DiffBlock }) => {
  const [isExpanded, setIsExpanded] = useState(false);
  const { format, kind, marker, words } = block;
  const labels = labelsOf(block);
  const isWhole = isChangedAsWhole(block);
  const isCollapsible = labels.length > 0 && canCollapse(words);
  const groups = isCollapsible && !isExpanded ? collapseWords(words) : groupWords(words);
  const indent = Math.min(format.indent, MAX_INDENT) * INDENT_REM;
  return (
    <div
      data-diff-block={kind}
      data-change={isWhole ? "" : undefined}
      className={cn(
        "grid min-w-0 scroll-mt-20 gap-1.5 px-3 py-2 text-muted-foreground",
        isWhole ? "bg-muted" : KIND_TINTS[kind],
      )}
    >
      {labels.length > 0 && <BlockLabels labels={labels} />}
      <div className="flex min-w-0 gap-2" style={{ paddingLeft: `${indent}rem` }}>
        {marker && <span className="shrink-0">{marker}</span>}
        <p
          className={cn(
            "min-w-0 flex-1 leading-relaxed [overflow-wrap:anywhere] whitespace-pre-wrap",
            (format.shape === "heading" || format.shape === "table-header") && "font-semibold",
            format.shape === "code" && "font-mono text-[0.9em]",
            format.quoteDepth > 0 && "border-l-2 border-primary/40 pl-3",
          )}
        >
          <ChangedText groups={groups} />
        </p>
      </div>
      {isCollapsible && (
        <Button
          variant="ghost"
          className="-ml-2 justify-self-start px-2 text-foreground underline underline-offset-4"
          aria-expanded={isExpanded}
          onClick={() => setIsExpanded(!isExpanded)}
        >
          {isExpanded ? "Rodyti tik pakeitimus" : "Rodyti visą pastraipą"}
        </Button>
      )}
    </div>
  );
});
