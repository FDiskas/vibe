import { CheckIcon, PencilIcon, XIcon } from "lucide-react";
import { useMemo, useState } from "react";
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
import { diffLines } from "@/lib/diff";
import { useDraft } from "@/lib/use-draft";
import { acceptProposal, rejectProposal } from "./proposal-store";

const PART_STYLES = {
  same: "text-muted-foreground",
  added: "bg-primary/10",
  removed: "bg-destructive/10 line-through decoration-destructive/60",
} as const;
const PART_SIGNS = { same: " ", added: "+", removed: "−" } as const;

const DiffView = ({ before, after }: { readonly before: string; readonly after: string }) => {
  const parts = useMemo(() => diffLines(before, after), [before, after]);
  return (
    <div className="grid rounded-md border text-sm">
      {parts.map(({ kind, text }, index) => (
        <p key={index} className={cn("flex gap-2 px-3 py-1 break-words", PART_STYLES[kind])}>
          <span
            aria-label={kind === "added" ? "Pridėta" : kind === "removed" ? "Pašalinta" : undefined}
          >
            {PART_SIGNS[kind]}
          </span>
          <span className="min-w-0 flex-1">{text}</span>
        </p>
      ))}
    </div>
  );
};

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
      <CardHeader>
        <CardTitle className="text-base">{title}</CardTitle>
      </CardHeader>
      <CardContent className="min-w-0">
        {isEditing ? (
          <div className="grid gap-2">
            <MarkdownEditor label={title} value={draft.text} onChange={draft.setText} />
            <DraftNote draft={draft} />
          </div>
        ) : (
          <Tabs defaultValue="result" className="min-w-0">
            <TabsList>
              <TabsTrigger value="result">Rezultatas</TabsTrigger>
              <TabsTrigger value="changes">Pakeitimai</TabsTrigger>
              <TabsTrigger value="original">Dabartinis</TabsTrigger>
            </TabsList>
            <TabsContent value="result">
              <MarkdownView markdown={draft.text} />
            </TabsContent>
            <TabsContent value="changes">
              <DiffView before={original} after={draft.text} />
            </TabsContent>
            <TabsContent value="original">
              <MarkdownView markdown={original} />
            </TabsContent>
          </Tabs>
        )}
      </CardContent>
      <CardFooter className="flex-wrap gap-2">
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
