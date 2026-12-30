import { CheckIcon } from "lucide-react";
import { useEffect, useId, useRef, type KeyboardEvent } from "react";
import { cn } from "cn";
import { InlineMarkdown } from "@/components/markdown/inline-markdown";
import { toPlainText } from "@/components/markdown/plain-text";
import { Badge } from "@/components/ui/badge";

export interface Choice {
  readonly id: string;
  /** Markdown, like the other texts of a choice. */
  readonly label: string;
  /** What the choice gains and costs, in one line. */
  readonly detail?: string | undefined;
  /** Why this choice is the recommended one, or null for an alternative. */
  readonly recommendation?: string | null;
  /** True for the choice that is saved now. */
  readonly isCurrent?: boolean;
}

interface ChoiceCardsProps {
  /** Names the group for a screen reader, which hears the words without the marks. */
  readonly legend: string;
  readonly choices: ReadonlyArray<Choice>;
  readonly value: string | null;
  readonly onChange: (id: string) => void;
  /** Lets the first press on a card do the whole step. The keyboard still selects first. */
  readonly onPick?: (id: string) => void;
  readonly isSideBySide?: boolean;
  /** True for the only group on the screen. Then number keys work wherever the focus is. */
  readonly isOnly?: boolean;
}

const TEXT_FIELDS = "input:not([type=radio]), textarea, select, [contenteditable=true]";

const isTyping = (target: EventTarget | null): boolean =>
  target instanceof Element && target.closest(TEXT_FIELDS) !== null;

interface NumberKey {
  readonly key: string;
  readonly target: EventTarget | null;
  readonly ctrlKey: boolean;
  readonly altKey: boolean;
  readonly metaKey: boolean;
}

/** The choice of a pressed number key, or undefined when the key means something else. */
const choiceOfKey = (
  { key, target, ctrlKey, altKey, metaKey }: NumberKey,
  choices: ReadonlyArray<Choice>,
): Choice | undefined =>
  !ctrlKey && !altKey && !metaKey && /^[1-9]$/.test(key) && !isTyping(target)
    ? choices[Number(key) - 1]
    : undefined;

/**
 * Cards around native radio inputs, so the arrow keys, the form and a screen reader work as usual.
 * Every card has the same weight. Only the badge and its reason tell the recommendation.
 */
export const ChoiceCards = ({
  legend,
  choices,
  value,
  onChange,
  onPick,
  isSideBySide = false,
  isOnly = false,
}: ChoiceCardsProps) => {
  const name = useId();
  const select = (id: string): void => {
    onChange(id);
    document.getElementById(`${name}-${id}`)?.focus();
  };
  // A new step gives the keyboard its choices at once. The arrow keys need the focus there.
  const takesFocus = useRef(isOnly);
  useEffect(() => {
    if (!takesFocus.current) return;
    takesFocus.current = false;
    if (value !== null && !isTyping(document.activeElement))
      document.getElementById(`${name}-${value}`)?.focus({ preventScroll: true });
  }, [name, value]);
  const onKey = (event: KeyboardEvent): void => {
    const choice = choiceOfKey(event, choices);
    if (choice) select(choice.id);
  };
  useEffect(() => {
    if (!isOnly) return undefined;
    const onDocumentKey = (event: globalThis.KeyboardEvent): void => {
      const choice = choiceOfKey(event, choices);
      if (choice) select(choice.id);
    };
    document.addEventListener("keydown", onDocumentKey);
    return () => document.removeEventListener("keydown", onDocumentKey);
  });
  return (
    <fieldset className="relative min-w-0" data-choice-cards>
      <legend className="sr-only">{toPlainText(legend)}</legend>
      <div className={cn("grid min-w-0 gap-2", isSideBySide && "sm:grid-cols-2")}>
        {choices.map(({ id, label, detail, recommendation = null, isCurrent = false }, index) => (
          <label
            key={id}
            className="group relative flex min-h-14 min-w-0 cursor-pointer items-start gap-3 rounded-lg border-2 border-border bg-background p-3 transition-colors hover:border-foreground/40 has-checked:border-primary has-checked:bg-primary/5 has-focus-visible:ring-[3px] has-focus-visible:ring-ring"
          >
            <input
              type="radio"
              id={`${name}-${id}`}
              name={name}
              value={id}
              checked={value === id}
              onChange={() => onChange(id)}
              // A press with the keyboard has no pointer behind it, so it only selects.
              onClick={({ detail: presses }) => presses > 0 && onPick?.(id)}
              onKeyDown={isOnly ? undefined : onKey}
              className="sr-only"
            />
            <span
              aria-hidden
              className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border-2 border-muted-foreground text-xs text-muted-foreground tabular-nums group-has-checked:border-primary group-has-checked:bg-primary group-has-checked:text-primary-foreground"
            >
              {value === id ? <CheckIcon className="size-3.5" strokeWidth={3} /> : index + 1}
            </span>
            <span className="grid min-w-0 flex-1 gap-1 text-sm [overflow-wrap:anywhere]">
              <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <InlineMarkdown markdown={label} className="text-base leading-snug font-medium" />
                {recommendation !== null && <Badge variant="outline">Rekomenduojama</Badge>}
                {isCurrent && <Badge variant="secondary">Dabartinis</Badge>}
              </span>
              {detail && <InlineMarkdown markdown={detail} className="text-muted-foreground" />}
              {recommendation && (
                <span>
                  Kodėl: <InlineMarkdown markdown={recommendation} />
                </span>
              )}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
};
