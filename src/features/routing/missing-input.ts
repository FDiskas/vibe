import type { Attachment, Question } from "@/db/rows";
import type { JobKind } from "@/shared/statuses";

interface JobInputs {
  readonly attachments: ReadonlyArray<Attachment>;
  readonly questions: ReadonlyArray<Question>;
}

/** Why a job has nothing to work with, or null when it has. */
export const findMissingInput = (
  kind: JobKind,
  { attachments, questions }: JobInputs,
): string | null => {
  if (kind === "image-description" && !attachments.some((a) => a.ownerKind === "description"))
    return "Prie aprašymo nėra pridėto vaizdo";
  if (kind === "embeddings" && !questions.some((q) => q.status === "resolved"))
    return "Dar nėra priimtų sprendimų, kuriuos būtų galima lyginti";
  return null;
};
