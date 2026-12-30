import { ArrowLeftIcon } from "lucide-react";
import type { ReactNode } from "react";
import { InlineMarkdown } from "@/components/markdown/inline-markdown";
import { Button } from "@/components/ui/button";
import { AutomationLine } from "./automation-line";
import { useWizard } from "./use-wizard";
import { stepKey } from "./wizard-step";

interface StepFrameProps {
  /** What the user decides or reads here. It can be a question, so it is Markdown. */
  readonly title: string;
  /** Small text above the title, for example the topic of a contradiction. */
  readonly kicker?: ReactNode;
  readonly children: ReactNode;
  /** The one main button. Null while only Amber works. */
  readonly primary: ReactNode;
  readonly secondary?: ReactNode;
}

/** One screen of the wizard: the step scrolls, and its buttons always stay in reach. */
export const StepFrame = ({ title, kicker, children, primary, secondary }: StepFrameProps) => {
  const { current, previous, goTo } = useWizard();
  return (
    <section
      data-wizard-step={stepKey(current)}
      aria-labelledby="wizard-step-title"
      className="flex min-h-0 flex-1 flex-col"
    >
      <div
        data-idea-content
        className="relative min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto px-4 pt-4 pb-6 sm:px-6"
      >
        <div className="grid min-w-0 gap-4">
          <div className="grid min-w-0 gap-1">
            {kicker && <div className="text-sm text-muted-foreground">{kicker}</div>}
            <h3
              id="wizard-step-title"
              className="text-xl leading-snug font-semibold text-pretty [overflow-wrap:anywhere]"
            >
              <InlineMarkdown markdown={title} />
            </h3>
          </div>
          {children}
        </div>
      </div>
      <AutomationLine />
      <footer className="flex flex-wrap items-start justify-end gap-2 border-t bg-background px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-6">
        {previous && (
          <Button variant="ghost" className="mr-auto -ml-2 px-2" onClick={() => goTo(previous)}>
            <ArrowLeftIcon />
            Atgal
          </Button>
        )}
        {secondary}
        {primary && (
          <div data-primary-action className="min-w-0">
            {primary}
          </div>
        )}
      </footer>
    </section>
  );
};
