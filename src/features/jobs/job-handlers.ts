import { analyzeIdea } from "@/features/analysis/analysis-job";
import { consistencyJob } from "@/features/consistency/consistency-job";
import { regenerateExport } from "@/features/export/regeneration-job";
import { discussIdea, replyToIdea } from "@/features/idea/discussion-jobs";
import { preparePreciseDescription } from "@/features/proposals/precise-description-job";
import { generateQuestion, replyToQuestion } from "@/features/questions/question-jobs";
import type { JobHandlers } from "./job-runner";

export const jobHandlers: JobHandlers = {
  "idea-discussion": discussIdea,
  "idea-reply": replyToIdea,
  "question-generation": generateQuestion,
  "question-reply": replyToQuestion,
  consistency: consistencyJob,
  "precise-description": preparePreciseDescription,
  "export-regeneration": regenerateExport,
  analysis: analyzeIdea,
};
