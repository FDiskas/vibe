import { ChevronDownIcon } from "lucide-react";
import type { ReactNode, Ref } from "react";
import { cn } from "cn";
import { InfoTip } from "@/components/info-tip";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";

const CARD_STYLE = "min-w-0 gap-3 py-4 shadow-none";

interface SettingsBlockProps {
  readonly title: string;
  readonly info?: string;
  readonly className?: string;
  /** Lets a link bring the screen and the keyboard to the block. */
  readonly focusRef?: Ref<HTMLDivElement>;
  readonly children: ReactNode;
}

/** Uses the width of the screen: two columns where they fit. */
export const SettingsGrid = ({ children }: { readonly children: ReactNode }) => (
  <div className="grid min-w-0 gap-4 lg:grid-cols-2 lg:items-start">{children}</div>
);

/** Blocks of one column follow each other without holes, whatever the height of the other column. */
export const SettingsColumn = ({ children }: { readonly children: ReactNode }) => (
  <div className="grid min-w-0 gap-4">{children}</div>
);

export const SettingsBlock = ({
  title,
  info,
  className,
  focusRef,
  children,
}: SettingsBlockProps) => (
  <Card ref={focusRef} tabIndex={focusRef ? -1 : undefined} className={cn(CARD_STYLE, className)}>
    <CardHeader className="flex min-h-11 items-center gap-1 px-5">
      <CardTitle>
        <h2 className="text-base">{title}</h2>
      </CardTitle>
      {info && <InfoTip text={info} />}
    </CardHeader>
    <CardContent className="grid min-w-0 gap-4 px-5">{children}</CardContent>
  </Card>
);

interface CollapsibleBlockProps extends SettingsBlockProps {
  /** Tells what is inside, so nobody has to open the block to find out. */
  readonly summary: string;
}

/** A full-width block for things that are set or read rarely. It starts closed. */
export const CollapsibleBlock = ({
  title,
  summary,
  info,
  className,
  children,
}: CollapsibleBlockProps) => (
  <Collapsible asChild>
    <Card className={cn(CARD_STYLE, "gap-0 py-2 lg:col-span-2", className)}>
      <div className="flex items-center gap-1 px-5">
        <h2 className="min-w-0 flex-1">
          <CollapsibleTrigger className="group flex min-h-14 w-full cursor-pointer items-center gap-3 rounded-md text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50">
            <ChevronDownIcon className="size-4 shrink-0 -rotate-90 text-muted-foreground transition-transform group-data-[state=open]:rotate-0" />
            <span className="grid min-w-0 gap-0.5">
              <span className="text-base leading-snug font-semibold">{title}</span>
              <span className="text-sm leading-snug font-normal text-muted-foreground">
                {summary}
              </span>
            </span>
          </CollapsibleTrigger>
        </h2>
        {info && <InfoTip text={info} />}
      </div>
      <CollapsibleContent>
        <CardContent className="grid min-w-0 gap-4 px-5 pt-3 pb-3">{children}</CardContent>
      </CollapsibleContent>
    </Card>
  </Collapsible>
);
