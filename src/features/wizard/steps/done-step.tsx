import {
  ArchiveIcon,
  ArchiveRestoreIcon,
  CircleCheckBigIcon,
  CircleDashedIcon,
  CircleXIcon,
  ExternalLinkIcon,
} from "lucide-react";
import { InlineMarkdown } from "@/components/markdown/inline-markdown";
import { MarkdownView } from "@/components/markdown/markdown-view";
import { toPlainText } from "@/components/markdown/plain-text";
import { Button } from "@/components/ui/button";
import { countOpenFindings } from "@/features/verification/completion";
import { sortVerificationItems } from "@/features/verification/prompts";
import { listTechnologyDecisions } from "@/features/technology/technology-decisions";
import { plural } from "@/lib/plural";
import { shortenText } from "@/lib/text";
import { VERIFICATION_STATUS_LABELS, type VerificationStatus } from "@/shared/statuses";
import { StepFrame } from "../step-frame";
import { useWizard } from "../use-wizard";

const SUMMARY_CHARS = 280;
const DECISIONS = { one: "sprendimas", few: "sprendimai", other: "sprendimų" };
const STATUS_ICONS = {
  waiting: CircleDashedIcon,
  done: CircleCheckBigIcon,
  rejected: CircleXIcon,
} satisfies Record<VerificationStatus, unknown>;

const Checklist = () => {
  const { items } = useWizard().rows;
  if (items.length === 0)
    return <p className="text-sm text-muted-foreground">Patikros punktų nebuvo.</p>;
  return (
    <ul className="divide-y rounded-lg border">
      {sortVerificationItems(items).map(({ id, title, status }) => {
        const Icon = STATUS_ICONS[status];
        return (
          <li key={id} className="flex items-start gap-3 px-3 py-2.5 text-sm">
            <Icon
              className={status === "done" ? "size-5 text-primary" : "size-5 text-muted-foreground"}
              aria-hidden
            />
            <InlineMarkdown markdown={title} className="min-w-0 flex-1 [overflow-wrap:anywhere]" />
            <span className="shrink-0 text-muted-foreground">
              {VERIFICATION_STATUS_LABELS[status]}
            </span>
          </li>
        );
      })}
    </ul>
  );
};

/** The end of the path: what came out of the idea, and where it is now. */
export const DoneStep = () => {
  const { rows, facts, actions, goTo } = useWizard();
  const { idea, items, questions } = rows;
  const { implementationUrl: url, isArchived } = idea;
  const technologies = listTechnologyDecisions(questions);
  const open = countOpenFindings(items);
  return (
    <StepFrame
      title={isArchived ? "Idėja archyve" : "Idėja baigta"}
      kicker={
        facts.answered.length > 0 &&
        `Kelias iki rezultato: ${plural(facts.answered.length, DECISIONS)}`
      }
      primary={
        isArchived ? (
          <Button onClick={() => void actions.restore(idea)}>
            <ArchiveRestoreIcon />
            Grąžinti iš archyvo
          </Button>
        ) : (
          <Button onClick={() => actions.archive(idea)}>
            <ArchiveIcon />
            Perkelti į archyvą
          </Button>
        )
      }
    >
      <section aria-label="Rezultatas" className="grid min-w-0 gap-3 rounded-lg border p-4">
        <p className="text-sm text-pretty [overflow-wrap:anywhere]">
          {shortenText(toPlainText(idea.descriptionMarkdown), SUMMARY_CHARS) ||
            toPlainText(idea.title)}
        </p>
        {technologies && <MarkdownView markdown={technologies} />}
        {url ? (
          <Button variant="outline" className="h-auto min-h-11 justify-self-start" asChild>
            <a href={url} target="_blank" rel="noopener noreferrer">
              <ExternalLinkIcon />
              <span className="min-w-0 whitespace-normal [overflow-wrap:anywhere]">{url}</span>
            </a>
          </Button>
        ) : (
          <Button
            variant="outline"
            className="justify-self-start"
            onClick={() => goTo({ stage: "build" })}
          >
            Pridėti įgyvendinimo nuorodą
          </Button>
        )}
      </section>
      <section aria-label="Patikra" className="grid min-w-0 gap-2">
        <h4 className="text-base font-semibold">Patikra</h4>
        <Checklist />
        {open > 0 && (
          <Button
            variant="outline"
            className="justify-self-start"
            onClick={() => goTo({ stage: "build" })}
          >
            Sutvarkyti likusius punktus ({open})
          </Button>
        )}
      </section>
      {!isArchived && (
        <p className="text-sm text-pretty text-muted-foreground">
          Archyve idėja netrukdys lentoje. Visą jos istoriją rasite ir grąžinsite bet kada.
        </p>
      )}
    </StepFrame>
  );
};
