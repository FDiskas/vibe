import type { Comment, GlossaryTerm, Idea, IdeaComment, Question } from "@/db/rows";
import { productQuestions } from "@/features/questions/meta-question";
import { shortenText } from "@/lib/text";

export type DecidedQuestion = Pick<
  Question,
  "id" | "title" | "bodyMarkdown" | "status" | "decisionMarkdown"
> &
  Partial<Pick<Question, "decisionRole">>;
export type ContextTerm = Pick<GlossaryTerm, "term" | "definitionMarkdown">;

const NONE = "(none)";
const DECISION_CHARS = 160;
/** A decision that touches the subject of the request keeps more of its conditions. */
const RELATED_DECISION_CHARS = 320;

const section = (title: string, body: string): string => `## ${title}\n\n${body.trim() || NONE}`;

const oneLine = (text: string): string => text.replace(/\s+/g, " ").trim();

/** The decisions about the product. An answer about the work itself is not one of them. */
export const resolvedQuestions = <Q extends DecidedQuestion>(questions: ReadonlyArray<Q>): Q[] =>
  productQuestions(questions).filter(
    ({ status, decisionMarkdown }) => status === "resolved" && Boolean(decisionMarkdown),
  );

const describeDecisions = (questions: ReadonlyArray<DecidedQuestion>): string =>
  resolvedQuestions(questions)
    .map(({ title, decisionMarkdown }) => `- ${title}: ${oneLine(decisionMarkdown ?? "")}`)
    .join("\n");

const describeGlossary = (terms: ReadonlyArray<ContextTerm>): string =>
  terms.map(({ term, definitionMarkdown }) => `- **${term}**: ${definitionMarkdown}`).join("\n");

const describeTermNames = (terms: ReadonlyArray<Pick<ContextTerm, "term">>): string =>
  terms.map(({ term }) => term).join(", ");

export interface IdeaContextInput {
  readonly idea: Pick<Idea, "title" | "descriptionMarkdown">;
  readonly questions: ReadonlyArray<DecidedQuestion>;
  readonly glossary: ReadonlyArray<ContextTerm>;
}

const buildContext = (
  idea: IdeaContextInput["idea"],
  parts: Readonly<Record<string, string>>,
): string =>
  [
    `# ${idea.title}`,
    section("Description", idea.descriptionMarkdown),
    ...Object.entries(parts).map(([title, body]) => section(title, body)),
  ].join("\n\n");

/** Whole decisions and definitions, for work that must apply each of them. */
export const buildIdeaContext = ({ idea, questions, glossary }: IdeaContextInput): string =>
  buildContext(idea, {
    Decisions: describeDecisions(questions),
    Glossary: describeGlossary(glossary),
  });

/** Whole decisions, but only the names of the terms. */
export const buildDecisionContext = ({ idea, questions, glossary }: IdeaContextInput): string =>
  buildContext(idea, {
    Decisions: describeDecisions(questions),
    "Glossary terms": describeTermNames(glossary),
  });

interface CompactContextInput extends IdeaContextInput {
  /** Resolved questions close to the subject, the closest first. */
  readonly related?: ReadonlyArray<DecidedQuestion>;
}

export const summarizeDecision = (
  { title, decisionMarkdown }: Pick<DecidedQuestion, "title" | "decisionMarkdown">,
  limit = DECISION_CHARS,
): string => `${title}: ${shortenText(oneLine(decisionMarkdown ?? ""), limit)}`;

/** One line for each decision, for work that must only know what is already closed. */
export const buildCompactContext = ({
  idea,
  questions,
  glossary,
  related = [],
}: CompactContextInput): string => {
  const isRelated = new Set(related.map(({ id }) => id));
  const decided = resolvedQuestions(questions);
  const isDecided = new Set(decided.map(({ id }) => id));
  return buildContext(idea, {
    Decisions: [
      ...related.map((question) => summarizeDecision(question, RELATED_DECISION_CHARS)),
      ...decided
        .filter(({ id }) => !isRelated.has(id))
        .map((question) => summarizeDecision(question)),
    ]
      .map((line) => `- ${line}`)
      .join("\n"),
    "Other covered topics": productQuestions(questions)
      .filter(({ id }) => !isDecided.has(id))
      .map(({ status, title }) => `- [${status}] ${title}`)
      .join("\n"),
    "Glossary terms": describeTermNames(glossary),
  });
};

export const describeThread = (
  comments: ReadonlyArray<Pick<Comment | IdeaComment, "author" | "bodyMarkdown">>,
): string =>
  section(
    "Discussion",
    comments
      .slice(-6)
      .map(
        ({ author, bodyMarkdown }) => `**${author === "ai" ? "Amber" : "User"}:** ${bodyMarkdown}`,
      )
      .join("\n\n"),
  );
