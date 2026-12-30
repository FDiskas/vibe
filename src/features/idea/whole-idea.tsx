import { Disclosure } from "@/components/disclosure";
import { InlineMarkdown } from "@/components/markdown/inline-markdown";
import { MarkdownView } from "@/components/markdown/markdown-view";
import { ConflictCard } from "@/features/consistency/conflict-card";
import { groupConflicts } from "@/features/consistency/open-conflicts";
import { useWizard } from "@/features/wizard/use-wizard";
import type { WizardStep } from "@/features/wizard/wizard-step";
import { DecisionsSummary } from "./decisions-summary";
import { DescriptionSection } from "./description-section";
import { ExtraActions } from "./extra-actions";
import { IdeaHistory } from "./idea-history";
import { SectionBlock } from "./section-block";

/** The idea as a document. It stands behind a tab, so it never comes before the next step. */
export const WholeIdea = ({ onOpenStep }: { readonly onOpenStep: (step: WizardStep) => void }) => {
  const { rows } = useWizard();
  const { questions, glossary, conflicts } = rows;
  const { toVerify } = groupConflicts(conflicts, questions);
  return (
    <div className="grid min-w-0 gap-6">
      <DescriptionSection {...rows} />
      <DecisionsSummary onOpenStep={onOpenStep} />
      {toVerify.length > 0 && (
        <SectionBlock title="Amber abejoja">
          {toVerify.map((conflict) => (
            <ConflictCard key={conflict.id} conflict={conflict} rows={rows} />
          ))}
        </SectionBlock>
      )}
      <div className="divide-y border-y">
        {glossary.length > 0 && (
          <Disclosure title={`Žodynas (${glossary.length})`} data-fold="glossary">
            <dl className="grid min-w-0 gap-2 pb-3 pl-6 text-sm">
              {glossary.map(({ id, term, definitionMarkdown }) => (
                <div key={id} className="min-w-0 [overflow-wrap:anywhere]">
                  <dt className="font-medium">
                    <InlineMarkdown markdown={term} />
                  </dt>
                  <dd>
                    <MarkdownView markdown={definitionMarkdown} className="text-muted-foreground" />
                  </dd>
                </div>
              ))}
            </dl>
          </Disclosure>
        )}
        <IdeaHistory rows={rows} />
        <ExtraActions rows={rows} onOpenStep={onOpenStep} />
      </div>
    </div>
  );
};
