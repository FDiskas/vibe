import {
  CheckIcon,
  ChevronDownIcon,
  ClockIcon,
  ImagePlusIcon,
  PencilIcon,
  Trash2Icon,
  XIcon,
  type LucideIcon,
} from "lucide-react";
import { useRef, useState } from "react";
import { cn } from "cn";
import { CopyIconButton } from "@/components/copy-button";
import { IconButton } from "@/components/icon-button";
import { MarkdownView } from "@/components/markdown/markdown-view";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useEvolu } from "@/db/evolu";
import type { Attachment, VerificationItem } from "@/db/rows";
import { AttachmentGallery } from "@/features/attachments/attachment-gallery";
import { useAttachFiles } from "@/features/attachments/use-attachments";
import { notifyWithUndo } from "@/lib/notify";
import type { VerificationStatus } from "@/shared/statuses";
import { ItemForm } from "./item-form";
import { fixPromptOf } from "./prompts";
import { setVerificationItemDeleted, updateVerificationItem } from "./verification-store";

const STATUS_BUTTONS: ReadonlyArray<
  readonly [status: VerificationStatus, label: string, icon: LucideIcon]
> = [
  ["waiting", "Laukia", ClockIcon],
  ["done", "Padaryta", CheckIcon],
  ["rejected", "Atmesta", XIcon],
];

interface VerificationItemCardProps {
  readonly item: VerificationItem;
  readonly attachments: ReadonlyArray<Attachment>;
}

export const VerificationItemCard = ({ item, attachments }: VerificationItemCardProps) => {
  const db = useEvolu();
  const attachFiles = useAttachFiles();
  const fileInput = useRef<HTMLInputElement>(null);
  const [isEditing, setIsEditing] = useState(false);
  const { id, ideaId, status } = item;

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
          {item.title}
        </h4>
        {item.detailMarkdown && <MarkdownView markdown={item.detailMarkdown} />}
        <AttachmentGallery attachments={attachments} attachedToId={id} />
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
            {STATUS_BUTTONS.map(([value, label, Icon]) => (
              <ToggleGroupItem key={value} value={value} className="px-3">
                <Icon />
                {label}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
          <div className="ml-auto flex">
            <IconButton
              label="Pridėti ekrano nuotrauką"
              icon={<ImagePlusIcon />}
              onClick={() => fileInput.current?.click()}
            />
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
        <input
          ref={fileInput}
          type="file"
          accept="image/*"
          multiple
          hidden
          aria-hidden
          tabIndex={-1}
          onChange={(event) => {
            void attachFiles([...(event.target.files ?? [])], {
              ideaId,
              ownerKind: "verification",
              attachedToId: id,
            });
            event.target.value = "";
          }}
        />
      </CardContent>
    </Card>
  );
};
