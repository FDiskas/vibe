import { nameIdea } from "@/features/board/title-job";
import { generateBatch } from "@/features/questions/batch-job";
import { internalJob } from "@/features/routing/internal-jobs";
import { suggest } from "@/features/questions/suggestion-job";
import { analyzeIdea } from "@/features/analysis/analysis-job";
import { consistencyJob } from "@/features/consistency/consistency-job";
import { regenerateExport } from "@/features/export/regeneration-job";
import { discussIdea, replyToIdea } from "@/features/idea/discussion-jobs";
import { preparePreciseDescription } from "@/features/proposals/precise-description-job";
import { generateQuestion, replyToQuestion } from "@/features/questions/question-jobs";
import { recommendTechnology } from "@/features/technology/technology-job";
import { checkWordingDrift } from "@/features/wording-drift/drift-job";
import type { JobHandlers } from "./job-runner";

export const jobHandlers: JobHandlers = {
  embeddings: internalJob,
  glossary: internalJob,
  title: nameIdea,
  summary: internalJob,
  duplicate: internalJob,
  topics: internalJob,
  "image-description": internalJob,
  "pre-check": internalJob,
  suggestion: suggest,
  "idea-discussion": discussIdea,
  "idea-reply": replyToIdea,
  "question-batch": generateBatch,
  "question-generation": generateQuestion,
  "question-reply": replyToQuestion,
  consistency: consistencyJob,
  "wording-drift": checkWordingDrift,
  "precise-description": preparePreciseDescription,
  "export-regeneration": regenerateExport,
  analysis: analyzeIdea,
  technology: recommendTechnology,
};
