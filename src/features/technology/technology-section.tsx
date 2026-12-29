import { CheckCheckIcon, OctagonAlertIcon, XIcon } from "lucide-react";
import { Disclosure } from "@/components/disclosure";
import { MarkdownView } from "@/components/markdown/markdown-view";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { useEvolu } from "@/db/evolu";
import type { AnalysisReport, Question, TechnologyItem } from "@/db/rows";
import { notifyWithUndo } from "@/lib/notify";
import { toItemViews, type ItemView } from "./item-state";
import { TechnologyItemCard } from "./technology-item-card";
import { acceptItems, rejectItems, restoreItems } from "./technology-store";

const NamedTechnologies = ({ report }: { readonly report: AnalysisReport }) => (
  <>
    {report.technologyBlockersMarkdown && (
      <Alert variant="destructive">
        <OctagonAlertIcon />
        <AlertTitle>Technologijų kliūtys</AlertTitle>
        <AlertDescription>
          <MarkdownView markdown={report.technologyBlockersMarkdown} />
        </AlertDescription>
      </Alert>
    )}
    {report.technologyMarkdown && (
      <div className="grid min-w-0 gap-1">
        <h5 className="text-sm font-medium">Patikrintos jūsų pasirinktos technologijos</h5>
        <MarkdownView markdown={report.technologyMarkdown} />
      </div>
    )}
  </>
);

interface ItemListProps {
  readonly views: ReadonlyArray<ItemView>;
  readonly questions: ReadonlyArray<Question>;
}

const ItemList = ({ views, questions }: ItemListProps) => (
  <ul className="min-w-0 divide-y rounded-lg border">
    {views.map((view) => (
      <TechnologyItemCard key={view.item.id} view={view} questions={questions} />
    ))}
  </ul>
);

const WholeRecommendation = ({ views, questions }: ItemListProps) => {
  const db = useEvolu();
  const items = views.map(({ item }) => item);
  const rejectAll = (): void => {
    rejectItems(db, items);
    notifyWithUndo("Rekomendacija atmesta", () => restoreItems(db, items));
  };
  return (
    <div className="flex flex-wrap gap-2">
      <Button variant="outline" onClick={() => acceptItems(db, items, questions)}>
        <CheckCheckIcon />
        Priimti visas ({items.length})
      </Button>
      <Button variant="ghost" onClick={rejectAll}>
        <XIcon />
        Atmesti visas
      </Button>
    </div>
  );
};

interface TechnologySectionProps {
  readonly report: AnalysisReport;
  readonly items: ReadonlyArray<TechnologyItem>;
  readonly questions: ReadonlyArray<Question>;
}

const summaryOf = (report: AnalysisReport, views: ReadonlyArray<ItemView>): string | null => {
  if (report.namedTechnologies === null) return "Ši analizė technologijų dar nevertino.";
  if (views.length === 0 && report.namedTechnologies === "") return "Naujų pasiūlymų nėra.";
  return null;
};

/** How to build the product. It stays apart from the findings about what to build. */
export const TechnologySection = ({ report, items, questions }: TechnologySectionProps) => {
  const views = toItemViews(items, questions);
  const pending = views.filter(({ state }) => state === "pending");
  const answered = views.filter(({ state }) => state !== "pending" && state !== "rejected");
  const rejected = views.filter(({ state }) => state === "rejected");
  const summary = summaryOf(report, views);
  return (
    <div className="grid min-w-0 gap-4">
      {summary && <p className="text-sm text-muted-foreground">{summary}</p>}
      <NamedTechnologies report={report} />
      {pending.length > 0 && (
        <>
          <p className="text-sm text-pretty text-muted-foreground">
            Tai tik pasiūlymas. Į aprašymą ir eksportą pateks tik tai, ką priimsite.
          </p>
          <ItemList views={pending} questions={questions} />
          {pending.length > 1 && <WholeRecommendation views={pending} questions={questions} />}
        </>
      )}
      {answered.length > 0 && <ItemList views={answered} questions={questions} />}
      {rejected.length > 0 && (
        <Disclosure title={`Atmestos technologijos: ${rejected.length}`}>
          <ItemList views={rejected} questions={questions} />
        </Disclosure>
      )}
    </div>
  );
};
