import { useIdeaRows } from "@/db/queries";
import type { Idea } from "@/db/rows";
import { useCredentials } from "@/features/settings/setting-store";

/** Every row that the screen of one idea shows. */
export const useIdeaScreenRows = (idea: Idea) => {
  const ideaId = idea.id;
  // A query without a reader loads again after each change. An AI button that appears later
  // would then wait for the keys, and the whole dialog would disappear for a moment.
  useCredentials();
  return {
    idea,
    questions: useIdeaRows("question", ideaId),
    glossary: useIdeaRows("glossaryTerm", ideaId),
    conflicts: useIdeaRows("conflict", ideaId),
    items: useIdeaRows("verificationItem", ideaId),
    attachments: useIdeaRows("attachment", ideaId),
    proposals: useIdeaRows("proposal", ideaId),
    jobs: useIdeaRows("jobLog", ideaId),
    reports: useIdeaRows("analysisReport", ideaId),
    technologyItems: useIdeaRows("technologyItem", ideaId),
    comments: useIdeaRows("ideaComment", ideaId),
  };
};

export type IdeaScreenRows = ReturnType<typeof useIdeaScreenRows>;
