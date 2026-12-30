import { z } from "zod";
import type { IdeaId } from "@/db/schema";
import { useDraft } from "@/lib/use-draft";
import { FIRST_PICK, type TechnologyPick } from "./technology-pick";

const picksSchema = z.record(z.string(), z.object({ id: z.string(), text: z.string() })).catch({});

const parsePicks = (text: string): Readonly<Record<string, TechnologyPick>> => {
  try {
    return picksSchema.parse(JSON.parse(text));
  } catch {
    return {};
  }
};

/** The choices that nobody confirmed yet. This device keeps them, also when the idea closes. */
export const usePicks = (ideaId: IdeaId) => {
  const draft = useDraft(`technology.${ideaId}`);
  const picks = parsePicks(draft.text);
  return [
    (itemId: string): TechnologyPick => picks[itemId] ?? FIRST_PICK,
    (itemId: string, pick: TechnologyPick): void =>
      draft.setText(JSON.stringify({ ...picks, [itemId]: pick })),
    draft.clear,
  ] as const;
};
