import { ChevronsUpDownIcon, PencilIcon } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Skeleton } from "@/components/ui/skeleton";

export const MODEL_ROW_STYLE = "h-auto min-h-11 justify-start text-left whitespace-normal";

/** What the list needs to know about the open dropdown. */
export interface DropdownState {
  /** The typed text without spaces around it. */
  readonly search: string;
  readonly close: () => void;
}

interface ModelDropdownProps {
  readonly model: string;
  readonly children: (state: DropdownState) => ReactNode;
}

/** The button with the chosen model, and a search field above the list that it opens. */
export const ModelDropdown = ({ model, children }: ModelDropdownProps) => {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState("");
  const close = (): void => {
    setSearch("");
    setIsOpen(false);
  };
  return (
    <div className="grid min-w-0 gap-2">
      <Label id="model-label">Modelis</Label>
      <Popover open={isOpen} onOpenChange={setIsOpen}>
        <PopoverTrigger asChild>
          <Button
            variant="outline"
            aria-labelledby="model-label"
            className="min-w-0 justify-between"
          >
            <span className="-ml-1 truncate pl-1">{model || "Pasirinkite"}</span>
            <ChevronsUpDownIcon className="opacity-50" />
          </Button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-(--radix-popover-trigger-width) min-w-64 p-2">
          <Input
            aria-label="Ieškoti modelio arba įrašyti jo ID"
            placeholder="Ieškokite arba įrašykite ID"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
          {children({ search: search.trim(), close })}
        </PopoverContent>
      </Popover>
    </div>
  );
};

export const ModelScroll = ({ children }: { readonly children: ReactNode }) => (
  <ScrollArea className="mt-2 h-64">
    <div className="grid grid-cols-[minmax(0,1fr)]">{children}</div>
  </ScrollArea>
);

export const LoadingRows = () => [1, 2, 3].map((row) => <Skeleton key={row} className="m-1 h-9" />);

interface TypedModelProps {
  readonly id: string;
  readonly onPick: () => void;
}

/** Typed text works as a model id, so a missing list never blocks. */
export const TypedModel = ({ id, onPick }: TypedModelProps) => (
  <Button variant="ghost" className={MODEL_ROW_STYLE} onClick={onPick}>
    <PencilIcon />
    <span className="min-w-0 break-all">Naudoti „{id}“</span>
  </Button>
);
