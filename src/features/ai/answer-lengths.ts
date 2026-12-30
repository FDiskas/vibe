/**
 * The only place for the length of an answer. The schema descriptions carry these texts, and the
 * system prompt only tells the model to follow the schema.
 */
export const LENGTHS = {
  ideaTitle: "The name of the idea, two to six words, without quotes.",
  questionTitle: "A short question, at most 12 words.",
  questionBody:
    "Why it matters for this product, with an edge case. One or two sentences, at most 40 words.",
  optionLabel: "The choice itself, at most 6 words.",
  optionTradeOff: "What it gains and what it costs, in one line, at most 18 words.",
  optionDecision: "The choice as a self-contained decision, with its edge cases, at most 40 words.",
  optionWhy: "Why the recommended option fits this product best, in one line, at most 15 words.",
  conflictTopic: "What both decisions are about, in plain words, at most 6 words.",
  decision: "At most 60 words. One self-contained decision, with its edge cases.",
  reply: "At most 120 words.",
  discussionReply: "At most 250 words.",
  definition: "One sentence, at most 25 words.",
  quote: "A short verbatim quote, at most 25 words.",
  note: "At most 20 words.",
  report:
    "At most 700 words. Level 2 headings, one short heading for each finding, with at most three sentences below it.",
  technologyChoice: "The name and the main version or plan, at most 10 words.",
  tradeOff: "The trade-off against the alternatives, in one or two sentences, at most 45 words.",
  technologyFinding: "At most 45 words.",
  listItem: "One sentence, at most 30 words.",
} as const;
