import { ChevronDownIcon, type LucideIcon } from "lucide-react";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { JobLog } from "@/db/rows";
import { JobSignal } from "@/features/jobs/job-signal";
import { isJobUnfinished } from "@/features/jobs/job-view";
import { EXTRA_SECTIONS, MAIN_SECTIONS, SECTION_JOBS, type IdeaSection } from "./idea-sections";

export interface SectionEntry {
  readonly title: string;
  readonly icon: LucideIcon;
  /** What waits in the section, in words. */
  readonly note?: string | null;
}

interface SectionNavProps {
  readonly entries: Record<IdeaSection, SectionEntry>;
  readonly jobs: ReadonlyArray<JobLog>;
  readonly current: IdeaSection;
  readonly onOpen: (section: IdeaSection) => void;
}

interface EntryLabelProps extends Pick<SectionNavProps, "entries" | "jobs"> {
  readonly section: IdeaSection;
}

const EntryLabel = ({ section, entries, jobs }: EntryLabelProps) => {
  const { title, icon: Icon, note } = entries[section];
  const running = jobs.filter(
    (job) => isJobUnfinished(job) && SECTION_JOBS[section]?.some((kind) => kind === job.jobKind),
  );
  return (
    <>
      <Icon aria-hidden />
      <span className="flex min-w-0 flex-1 flex-wrap items-baseline justify-between gap-x-2 text-left">
        <span className="min-w-0 [overflow-wrap:anywhere]">{title}</span>
        {note && (
          <span className="text-xs font-normal text-muted-foreground tabular-nums">{note}</span>
        )}
      </span>
      <JobSignal jobs={running} />
    </>
  );
};

/** All sections at a glance, always in the same order. Only one of them is open. */
export const SectionSidebar = ({ entries, jobs, current, onOpen }: SectionNavProps) => (
  <nav
    aria-label="Idėjos skiltys"
    className="hidden w-64 shrink-0 overflow-y-auto border-r bg-muted/40 p-3 md:block"
  >
    {[MAIN_SECTIONS, EXTRA_SECTIONS].map((group) => (
      <ul key={group[0]} className="grid gap-0.5 not-first:mt-3 not-first:border-t not-first:pt-3">
        {group.map((section) => (
          <li key={section}>
            <Button
              type="button"
              variant="ghost"
              aria-current={section === current || undefined}
              className={cn(
                "h-auto min-h-11 w-full justify-start px-3 whitespace-normal",
                section === current
                  ? "bg-primary/10 text-foreground hover:bg-primary/15 [&_svg]:text-primary"
                  : "font-normal [&_svg]:text-muted-foreground",
              )}
              onClick={() => onOpen(section)}
            >
              <EntryLabel section={section} entries={entries} jobs={jobs} />
            </Button>
          </li>
        ))}
      </ul>
    ))}
  </nav>
);

/** The same choice for a narrow screen, as one button. */
export const SectionPicker = ({ entries, jobs, current, onOpen }: SectionNavProps) => (
  <nav aria-label="Idėjos skiltys" className="border-b px-4 py-2 md:hidden">
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="secondary"
          className="h-auto min-h-11 w-full whitespace-normal"
        >
          <EntryLabel section={current} entries={entries} jobs={jobs} />
          <ChevronDownIcon className="text-muted-foreground" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-(--radix-dropdown-menu-trigger-width)">
        <DropdownMenuRadioGroup
          value={current}
          onValueChange={(section) => onOpen(section as IdeaSection)}
        >
          {[MAIN_SECTIONS, EXTRA_SECTIONS].map((group, index) => (
            <div key={group[0]}>
              {index > 0 && <DropdownMenuSeparator />}
              {group.map((section) => (
                <DropdownMenuRadioItem key={section} value={section} className="min-h-11">
                  <EntryLabel section={section} entries={entries} jobs={jobs} />
                </DropdownMenuRadioItem>
              ))}
            </div>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  </nav>
);
