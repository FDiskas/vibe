import { CoinsIcon, ExternalLinkIcon, HammerIcon } from "lucide-react";
import { ExplainedBadge } from "@/components/explained-badge";
import { Button } from "@/components/ui/button";
import { hasImplementationMark } from "@/db/idea-status";
import type { Idea } from "@/db/rows";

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

export const CostBadge = ({ cost }: { readonly cost: string }) => (
  <ExplainedBadge icon={CoinsIcon} label={cost} variant="ghost">
    <p>Tiek kainavo šios idėjos DI darbai.</p>
  </ExplainedBadge>
);
