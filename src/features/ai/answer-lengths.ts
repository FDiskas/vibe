/**
 * The only place for the length of an answer. The schema descriptions carry these texts, and the
 * system prompt only tells the model to follow the schema.
 */
export const LENGTHS = {
  questionTitle: "A short question, at most 12 words.",
  questionBody:
    "At most 100 words: why it matters in one sentence, each concrete option as one line, and a one-line recommendation.",
  batchBody: "One sentence with the concrete options and an edge case, at most 40 words.",
  suggestedDecision:
    "At most 60 words. The recommended answer as a self-contained decision. Do not argue for it again, because the body already states the trade-off.",
  decision: "At most 60 words. One self-contained decision, with its edge cases.",
  reply: "At most 120 words.",
  discussionReply: "At most 250 words.",
  definition: "One sentence, at most 25 words.",
  quote: "A short verbatim quote, at most 25 words.",
  note: "At most 20 words.",
  report: "At most 700 words.",
  technologyChoice: "The name and the main version or plan, at most 10 words.",
  tradeOff: "The trade-off against the alternatives, in one or two sentences, at most 45 words.",
  technologyFinding: "At most 45 words.",
  listItem: "One sentence, at most 30 words.",
} as const;
