import { Fragment } from "react";
import { cn } from "cn";
import type { Mark } from "./inline-text";
import type { DiffWord } from "./word-diff";
import type { WordGroup } from "./word-groups";
import { spaceBetween, toTextRuns } from "./word-text";

/** Underline and strikethrough belong to the diff, so links and struck text are drawn without them. */
const MARK_CLASSES: Readonly<Record<Mark, string>> = {
  bold: "font-semibold",
  italic: "italic",
  code: "font-mono text-[0.9em]",
  strike: "",
  link: "",
};
const HIGHLIGHT = "rounded-sm box-decoration-clone px-0.5 text-foreground";

const Words = ({ words }: { readonly words: ReadonlyArray<DiffWord> }) =>
  toTextRuns(words).map(({ text, marks }, index) =>
    marks.length === 0 ? (
      <Fragment key={index}>{text}</Fragment>
    ) : (
      <span key={index} className={cn(marks.map((mark) => MARK_CLASSES[mark]))}>
        {text}
      </span>
    ),
  );

const wordsOf = (group: WordGroup): ReadonlyArray<DiffWord> =>
  group.kind === "change" ? [...group.removed, ...group.added] : group.words;

const Group = ({ group }: { readonly group: WordGroup }) => {
  if (group.kind === "hidden") return <span data-hidden-words> […] </span>;
  if (group.kind === "same") return <Words words={group.words} />;
  const { removed, added } = group;
  const [firstAdded] = added;
  return (
    <span data-change className="scroll-mt-20 rounded-sm">
      {removed.length > 0 && (
        <del
          className={cn(
            HIGHLIGHT,
            "bg-destructive/25 line-through decoration-destructive decoration-1",
          )}
        >
          <Words words={removed} />
        </del>
      )}
      {removed.length > 0 && firstAdded && spaceBetween(removed.at(-1), firstAdded)}
      {added.length > 0 && (
        <ins
          className={cn(
            HIGHLIGHT,
            "bg-primary/25 underline decoration-primary decoration-2 underline-offset-4",
          )}
        >
          <Words words={added} />
        </ins>
      )}
    </span>
  );
};

/** The white space stays outside the highlight, so exactly the changed words stand out. */
export const ChangedText = ({ groups }: { readonly groups: ReadonlyArray<WordGroup> }) =>
  groups.map((group, index) => {
    const previous = groups[index - 1];
    const [first] = wordsOf(group);
    const needsSpace = first && group.kind !== "hidden" && previous?.kind !== "hidden";
    return (
      <Fragment key={index}>
        {needsSpace && spaceBetween(previous && wordsOf(previous).at(-1), first)}
        <Group group={group} />
      </Fragment>
    );
  });
