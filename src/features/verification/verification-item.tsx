import {
  CheckIcon,
  ChevronDownIcon,
  ClockIcon,
  PencilIcon,
  Trash2Icon,
  XIcon,
  type LucideIcon,
} from "lucide-react";
import { useState } from "react";
import { cn } from "cn";
import { CopyIconButton } from "@/components/copy-button";
import { IconButton } from "@/components/icon-button";
import { InlineMarkdown } from "@/components/markdown/inline-markdown";
import { MarkdownView } from "@/components/markdown/markdown-view";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useEvolu } from "@/db/evolu";
import type { Attachment, VerificationItem } from "@/db/rows";
import { AttachButton } from "@/features/attachments/attach-button";
import { StoredImageStrip } from "@/features/attachments/image-strip";
import { useStoredImages } from "@/features/attachments/use-stored-images";
import { notifyWithUndo } from "@/lib/notify";
import {
  VERIFICATION_STATUS_LABELS,
  VERIFICATION_STATUSES,
  type VerificationStatus,
} from "@/shared/statuses";
import { ItemForm } from "./item-form";
import { fixPromptOf } from "./prompts";
import { setVerificationItemDeleted, updateVerificationItem } from "./verification-store";

const STATUS_ICONS: Record<VerificationStatus, LucideIcon> = {
  waiting: ClockIcon,
  done: CheckIcon,
  rejected: XIcon,
};

interface VerificationItemCardProps {
  readonly item: VerificationItem;
  readonly attachments: ReadonlyArray<Attachment>;
}

export const VerificationItemCard = ({ item, attachments }: VerificationItemCardProps) => {
  const db = useEvolu();
  const [isEditing, setIsEditing] = useState(false);
  const { id, ideaId, status } = item;
  const images = useStoredImages(
    { ideaId, ownerKind: "verification", attachedToId: id },
    attachments,
  );

  if (isEditing) {
    return (
      <ItemForm
        draftName={id}
        initial={item}
        onSave={(text) => updateVerificationItem(db, id, text)}
        onClose={() => setIsEditing(false)}
      />
    );
  }
  return (
    <Card className={cn("py-3", status !== "waiting" && "bg-muted/50")} data-item-status={status}>
      <CardContent className="grid min-w-0 gap-3 px-4">
        <h4 className={cn("text-sm font-medium break-words", status === "done" && "line-through")}>
          <InlineMarkdown markdown={item.title} />
        </h4>
        {item.detailMarkdown && <MarkdownView markdown={item.detailMarkdown} />}
        <StoredImageStrip stored={images} />
        <Collapsible>
          <div className="flex items-center">
            <CollapsibleTrigger asChild>
              <Button variant="ghost" className="group -ml-3 text-muted-foreground">
                <ChevronDownIcon className="transition-transform group-data-[state=open]:rotate-180" />
                Pataisymo užklausa
              </Button>
            </CollapsibleTrigger>
            <CopyIconButton text={fixPromptOf(item)} label="Kopijuoti pataisymą" />
          </div>
          <CollapsibleContent>
            <MarkdownView markdown={fixPromptOf(item)} className="rounded-md bg-muted p-3" />
          </CollapsibleContent>
        </Collapsible>
        <div className="flex flex-wrap items-center gap-2">
          <ToggleGroup
            type="single"
            variant="outline"
            value={status}
            aria-label="Būsena"
            onValueChange={(value) =>
              value &&
              updateVerificationItem(db, id, {
                status: value as VerificationStatus,
              })
            }
          >
            {VERIFICATION_STATUSES.map((value) => {
              const Icon = STATUS_ICONS[value];
              return (
                <ToggleGroupItem key={value} value={value}>
                  <Icon />
                  {VERIFICATION_STATUS_LABELS[value]}
                </ToggleGroupItem>
              );
            })}
          </ToggleGroup>
          <div className="ml-auto flex">
            <AttachButton label="Pridėti ekrano nuotrauką" onFiles={images.add} />
            <IconButton
              label="Redaguoti"
              icon={<PencilIcon />}
              onClick={() => setIsEditing(true)}
            />
            <IconButton
              label="Pašalinti"
              icon={<Trash2Icon />}
              onClick={() => {
                setVerificationItemDeleted(db, id, true);
                notifyWithUndo("Punktas pašalintas", () =>
                  setVerificationItemDeleted(db, id, false),
                );
              }}
            />
          </div>
        </div>
      </CardContent>
    </Card>
  );
};
