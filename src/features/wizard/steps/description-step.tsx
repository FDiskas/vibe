import { useState } from "react";
import { useWizard } from "../use-wizard";
import { pendingProposal } from "@/features/proposals/proposal-store";
import { useDraft } from "@/lib/use-draft";
import { DescriptionEditor } from "./description-editor";
import { DescriptionReview } from "./description-review";
import { DescriptionText } from "./description-text";

/** The precise description: Amber writes it, and the user confirms, edits or renews it. */
export const DescriptionStep = () => {
  const { rows } = useWizard();
  const { idea, proposals } = rows;
  const proposal = pendingProposal(proposals, "precise");
  const text = proposal?.bodyMarkdown ?? idea.descriptionMarkdown;
  const draft = useDraft(`precise.${proposal?.id ?? idea.id}`, text);
  const [isEditing, setIsEditing] = useState(false);
  const edit = (): void => setIsEditing(true);
  const close = (): void => {
    draft.clear();
    setIsEditing(false);
  };
  if (isEditing || draft.isSaved)
    return <DescriptionEditor draft={draft} proposal={proposal} onClose={close} />;
  if (proposal) return <DescriptionReview key={proposal.id} proposal={proposal} onEdit={edit} />;
  return <DescriptionText onEdit={edit} />;
};
