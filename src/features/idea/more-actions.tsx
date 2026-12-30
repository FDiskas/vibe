import {
  BookOpenIcon,
  ChevronUpIcon,
  ClipboardCheckIcon,
  CircleHelpIcon,
  FileOutputIcon,
  ImageIcon,
  LightbulbIcon,
  ListPlusIcon,
  MessagesSquareIcon,
  MicroscopeIcon,
  PlusIcon,
  SpellCheckIcon,
  TextQuoteIcon,
  TriangleAlertIcon,
} from "lucide-react";
import { useState, type RefObject } from "react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { isPreciseConfirmed } from "@/features/proposals/description-state";
import { currentQuestion } from "@/features/questions/question-flow";
import { findMissingInput } from "@/features/routing/missing-input";
import { JobMenuItem } from "@/features/routing/job-menu-item";
import type { TierChoice } from "@/features/routing/tier-menu";
import { TierSubmenu } from "@/features/routing/tier-submenu";
import { DRIFT_NEEDS_CONFIRMED } from "@/features/wording-drift/latest-drift";
import type { PrimaryAction } from "./primary-action";
import type { IdeaScreenRows } from "./use-idea-rows";

interface MoreActionsProps {
  readonly rows: IdeaScreenRows;
  /** The main button already offers this one. */
  readonly primary: PrimaryAction;
  readonly triggerRef: RefObject<HTMLButtonElement | null>;
  readonly onExport: () => void;
  readonly onAddQuestion: () => void;
}

const AiItems = ({ rows, primary }: Pick<MoreActionsProps, "rows" | "primary">) => {
  const { idea, jobs, questions, proposals } = rows;
  // The menu unmounts when it closes, so the choice is valid for one action only.
  const [tier, setTier] = useState<TierChoice>("auto");
  const shared = { ideaId: idea.id, jobs, tier };
  const open = currentQuestion(questions);
  return (
    <>
      <TierSubmenu choice={tier} onChoose={setTier} />
      {idea.status === "ready" && (
        <JobMenuItem
          {...shared}
          kind="analysis"
          icon={MicroscopeIcon}
          label="Patikrinti prieš eksportą"
        />
      )}
      {primary !== "prepare" && (
        <JobMenuItem
          {...shared}
          kind="precise-description"
          icon={ClipboardCheckIcon}
          label="Paruošti tikslų aprašymą"
        />
      )}
      <JobMenuItem
        {...shared}
        kind="consistency"
        icon={TriangleAlertIcon}
        label="Tikrinti prieštaravimus"
      />
      {idea.status === "ready" && (
        <JobMenuItem
          {...shared}
          kind="wording-drift"
          icon={SpellCheckIcon}
          label="Tikrinti aprašymo formuluotes"
          disabledReason={isPreciseConfirmed(proposals, questions) ? null : DRIFT_NEEDS_CONFIRMED}
        />
      )}
      {open && (
        <JobMenuItem
          {...shared}
          kind="suggestion"
          targetId={open.id}
          icon={LightbulbIcon}
          label="Siūlyti sprendimą"
        />
      )}
      {primary !== "ask" && (
        <JobMenuItem
          {...shared}
          kind="question-generation"
          icon={CircleHelpIcon}
          label="Kitas klausimas"
        />
      )}
      <JobMenuItem
        {...shared}
        kind="question-batch"
        icon={ListPlusIcon}
        label="Keli klausimai iš karto"
      />
      {primary !== "discuss" && (
        <JobMenuItem
          {...shared}
          kind="idea-discussion"
          icon={MessagesSquareIcon}
          label="Aptarti idėją"
        />
      )}
      <JobMenuItem {...shared} kind="glossary" icon={BookOpenIcon} label="Papildyti žodyną" />
      <JobMenuItem {...shared} kind="summary" icon={TextQuoteIcon} label="Vidinė santrauka" />
      <JobMenuItem
        {...shared}
        kind="image-description"
        icon={ImageIcon}
        label="Aprašyti vaizdą"
        disabledReason={findMissingInput("image-description", rows)}
      />
    </>
  );
};

/** Everything that is not the next step, in one place. */
export const MoreActions = ({
  rows,
  primary,
  triggerRef,
  onExport,
  onAddQuestion,
}: MoreActionsProps) => (
  <DropdownMenu>
    <DropdownMenuTrigger asChild>
      <Button ref={triggerRef} variant="outline">
        Daugiau veiksmų
        <ChevronUpIcon className="text-muted-foreground" />
      </Button>
    </DropdownMenuTrigger>
    <DropdownMenuContent align="end" side="top" className="w-80 max-w-[calc(100vw-1.5rem)]">
      {primary !== "export" && (
        <DropdownMenuItem onSelect={onExport}>
          <FileOutputIcon />
          Eksportuoti
        </DropdownMenuItem>
      )}
      <DropdownMenuItem onSelect={onAddQuestion}>
        <PlusIcon />
        Klausimas ranka
      </DropdownMenuItem>
      <DropdownMenuSeparator />
      <DropdownMenuLabel>Atlieka DI</DropdownMenuLabel>
      <AiItems rows={rows} primary={primary} />
    </DropdownMenuContent>
  </DropdownMenu>
);
