import type { JobKind } from "@/shared/statuses";

export interface JobLimits {
  /** Thought tokens that the model may spend before it answers. */
  readonly thinking: number;
  /** Tokens of the visible answer. */
  readonly answer: number;
}

export const CONNECTION_TEST_LIMITS: JobLimits = { thinking: 0, answer: 128 };

/** The only place that sets token limits. Every request of a job sends both to the provider. */
export const JOB_LIMITS: Record<JobKind, JobLimits> = {
  embeddings: { thinking: 0, answer: 512 },
  glossary: { thinking: 512, answer: 768 },
  title: { thinking: 0, answer: 128 },
  summary: { thinking: 512, answer: 512 },
  duplicate: { thinking: 0, answer: 256 },
  topics: { thinking: 0, answer: 256 },
  "image-description": { thinking: 512, answer: 768 },
  "pre-check": { thinking: 512, answer: 768 },
  "idea-reply": { thinking: 1024, answer: 1536 },
  "question-reply": { thinking: 1024, answer: 1280 },
  suggestion: { thinking: 1024, answer: 1280 },
  "idea-discussion": { thinking: 1024, answer: 2048 },
  "question-batch": { thinking: 2048, answer: 6144 },
  "question-generation": { thinking: 1536, answer: 2560 },
  // A comparison of meanings needs more than the low effort that 2048 stands for.
  consistency: { thinking: 4096, answer: 3072 },
  "export-regeneration": { thinking: 4096, answer: 3072 },
  "wording-drift": { thinking: 4096, answer: 3072 },
  "precise-description": { thinking: 4096, answer: 8192 },
  analysis: { thinking: 8192, answer: 7680 },
  technology: { thinking: 4096, answer: 5120 },
};
