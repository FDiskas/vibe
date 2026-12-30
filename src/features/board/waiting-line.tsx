import { Link } from "@/app/link";
import { ideaPath } from "@/app/router";
import { UnlinkedMarkdown } from "@/components/markdown/inline-markdown";
import type { Idea } from "@/db/rows";
import { plural } from "@/lib/plural";
import type { CardSummary } from "./card-summary";
import { waitingIdeas } from "./board-order";

const IDEAS = { one: "idėja", few: "idėjos", other: "idėjų" };

interface WaitingLineProps {
  readonly ideas: ReadonlyArray<Idea>;
  readonly summaryOf: (id: Idea["id"]) => CardSummary;
}

/** One line that tells where the user is needed, with the way there. */
export const WaitingLine = ({ ideas, summaryOf }: WaitingLineProps) => {
  const waiting = waitingIdeas(ideas, summaryOf);
  const [first] = waiting;
  if (!first)
    return (
      <p data-waiting-line className="text-sm text-muted-foreground">
        Dabar jūsų nelaukia nė viena idėja.
      </p>
    );
  return (
    <p data-waiting-line className="min-w-0 text-sm [overflow-wrap:anywhere]">
      Jūsų laukia {plural(waiting.length, IDEAS)}. Kita:{" "}
      <Link
        href={ideaPath(first.id)}
        className="inline-flex min-h-11 max-w-full items-center font-medium text-primary underline underline-offset-4"
      >
        <span>
          <UnlinkedMarkdown markdown={first.title} /> –{" "}
          {summaryOf(first.id).next.label.toLocaleLowerCase("lt")}
        </span>
      </Link>
    </p>
  );
};
