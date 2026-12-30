import { CheckIcon, PencilIcon, XIcon } from "lucide-react";
import { useState } from "react";
import { cn } from "cn";
import { ActionButton } from "@/components/action-button";
import { DraftNote } from "@/components/draft-note";
import { MarkdownEditor } from "@/components/markdown/markdown-editor";
import { MarkdownView } from "@/components/markdown/markdown-view";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useEvolu } from "@/db/evolu";
import type { Idea, Proposal } from "@/db/rows";
import { ChangesView } from "@/features/description-diff/changes-view";
import { useDraft } from "@/lib/use-draft";
import { acceptProposal, rejectProposal } from "./proposal-store";

/** Three tabs with their usual padding are wider than the smallest phone. */
const NARROW_TAB = "max-[22rem]:px-1";
const NARROW_CARD = "max-[22rem]:px-4";

interface ProposalPanelProps {
  readonly idea: Idea;
  readonly proposal: Proposal;
  readonly title: string;
  readonly original: string;
}

/** Nothing changes until the user confirms the proposal. */
export const ProposalPanel = ({ idea, proposal, title, original }: ProposalPanelProps) => {
  const db = useEvolu();
  const [isEditing, setIsEditing] = useState(false);
  const draft = useDraft(`proposal.${proposal.id}`, proposal.bodyMarkdown);
  const isEmpty = draft.text.trim() === "";
  return (
    <Card className="border-primary/40">
      <CardHeader className={NARROW_CARD}>
        <CardTitle className="text-base">{title}</CardTitle>
      </CardHeader>
      <CardContent className={cn("min-w-0", NARROW_CARD)}>
        {isEditing ? (
          <div className="grid gap-2">
            <MarkdownEditor label={title} value={draft.text} onChange={draft.setText} />
            <DraftNote draft={draft} />
          </div>
        ) : (
          <Tabs defaultValue="result" className="min-w-0">
            <TabsList>
              <TabsTrigger value="result" className={NARROW_TAB}>
                Rezultatas
              </TabsTrigger>
              <TabsTrigger value="changes" className={NARROW_TAB}>
                Pakeitimai
              </TabsTrigger>
              <TabsTrigger value="original" className={NARROW_TAB}>
                Dabartinis
              </TabsTrigger>
            </TabsList>
            <TabsContent value="result">
              <MarkdownView markdown={draft.text} />
            </TabsContent>
            <TabsContent value="changes">
              <ChangesView before={original} after={draft.text} />
            </TabsContent>
            <TabsContent value="original">
              <MarkdownView markdown={original} />
            </TabsContent>
          </Tabs>
        )}
      </CardContent>
      <CardFooter className={cn("flex-wrap gap-2", NARROW_CARD)}>
        <ActionButton
          variant="outline"
          disabledReason={isEmpty ? "Aprašymas tuščias" : null}
          onClick={() => {
            acceptProposal(db, idea, {
              proposal,
              bodyMarkdown: draft.text.trim(),
            });
            draft.clear();
          }}
        >
          <CheckIcon />
          Patvirtinti
        </ActionButton>
        <Button variant="ghost" onClick={() => setIsEditing(!isEditing)}>
          <PencilIcon />
          {isEditing ? "Peržiūrėti" : "Redaguoti"}
        </Button>
        <Button
          variant="ghost"
          onClick={() => {
            rejectProposal(db, proposal);
            draft.clear();
          }}
        >
          <XIcon />
          Atmesti
        </Button>
      </CardFooter>
    </Card>
  );
};
