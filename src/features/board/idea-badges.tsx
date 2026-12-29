import {
  CircleAlertIcon,
  CircleHelpIcon,
  CoinsIcon,
  ExternalLinkIcon,
  HammerIcon,
  ListChecksIcon,
  TriangleAlertIcon,
} from "lucide-react";
import { Link } from "@/app/link";
import { ideaPath, settingsPath } from "@/app/router";
import { ExplainedBadge } from "@/components/explained-badge";
import { Button } from "@/components/ui/button";
import { hasImplementationMark } from "@/db/idea-status";
import type { Idea } from "@/db/rows";
import type { CardSummary } from "./card-summary";

export const ImplementingBadge = ({ idea }: { readonly idea: Idea }) =>
  hasImplementationMark(idea) && (
    <ExplainedBadge icon={HammerIcon} label="Įgyvendinama">
      <p>Pagal šią idėją jau kuriamas produktas. Žymą keičia idėjos būsenos meniu.</p>
      {idea.implementationUrl ? (
        <Button variant="outline" className="h-auto min-h-11 justify-start" asChild>
          <a href={idea.implementationUrl} target="_blank" rel="noopener noreferrer">
            <ExternalLinkIcon />
            <span className="min-w-0 whitespace-normal [overflow-wrap:anywhere]">
              {idea.implementationUrl}
            </span>
          </a>
        </Button>
      ) : (
        <p className="text-muted-foreground">Nuorodos dar nėra.</p>
      )}
    </ExplainedBadge>
  );

interface CostBadgeProps {
  readonly cost: string;
  readonly hasUnknownCost: boolean;
}

export const CostBadge = ({ cost, hasUnknownCost }: CostBadgeProps) => (
  <ExplainedBadge icon={CoinsIcon} label={cost} variant="ghost">
    <p>Tiek kainavo visi šios idėjos DI darbai.</p>
    {hasUnknownCost && (
      <p>„+ nežinoma“ reiškia, kad dalies darbų kainos tiekėjas nepranešė, todėl suma didesnė.</p>
    )}
    <Button variant="outline" asChild>
      <Link href={settingsPath("stats")}>Atverti statistiką</Link>
    </Button>
  </ExplainedBadge>
);

const OpenIdea = ({ idea }: { readonly idea: Idea }) => (
  <Button variant="outline" asChild>
    <Link href={ideaPath(idea.id)}>Atverti idėją</Link>
  </Button>
);

interface CardBadgesProps {
  readonly idea: Idea;
  readonly summary: CardSummary;
}

export const CardBadges = ({ idea, summary }: CardBadgesProps) => (
  <>
    <ImplementingBadge idea={idea} />
    {summary.stoppedJobs > 0 && (
      <ExplainedBadge icon={CircleAlertIcon} label={`Sustojo DI darbai: ${summary.stoppedJobs}`}>
        <p>Šie automatiniai darbai nepavyko ir laukia jūsų sprendimo.</p>
        <OpenIdea idea={idea} />
      </ExplainedBadge>
    )}
    {summary.openQuestions > 0 && (
      <ExplainedBadge icon={CircleHelpIcon} label={`Atviri klausimai: ${summary.openQuestions}`}>
        <p>Tiek klausimų dar laukia jūsų atsakymo.</p>
        <OpenIdea idea={idea} />
      </ExplainedBadge>
    )}
    {summary.openConflicts > 0 && (
      <ExplainedBadge
        icon={TriangleAlertIcon}
        label={`Prieštaravimai: ${summary.openConflicts}`}
        variant="warning"
      >
        <p>Tiek teiginių porų prieštarauja viena kitai. Atverkite idėją ir pasirinkite teisingą.</p>
        <OpenIdea idea={idea} />
      </ExplainedBadge>
    )}
    {!idea.isArchived && summary.waitingItems > 0 && (
      <ExplainedBadge icon={ListChecksIcon} label={`Laukia patikros: ${summary.waitingItems}`}>
        <p>Tiek įgyvendinimo pastabų dar nesutvarkyta.</p>
        <OpenIdea idea={idea} />
      </ExplainedBadge>
    )}
    {summary.hasCost && <CostBadge cost={summary.cost} hasUnknownCost={summary.hasUnknownCost} />}
  </>
);
