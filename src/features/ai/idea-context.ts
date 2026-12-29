import type { Comment, GlossaryTerm, Idea, IdeaComment, Question } from "@/db/rows";

export type DecidedQuestion = Pick<
  Question,
  "id" | "title" | "bodyMarkdown" | "status" | "decisionMarkdown"
>;
export type ContextTerm = Pick<GlossaryTerm, "term" | "definitionMarkdown">;

const NONE = "(none)";

const section = (title: string, body: string): string => `## ${title}\n\n${body.trim() || NONE}`;

export const resolvedQuestions = <Q extends DecidedQuestion>(questions: ReadonlyArray<Q>): Q[] =>
  questions.filter(
    ({ status, decisionMarkdown }) => status === "resolved" && Boolean(decisionMarkdown),
  );

const describeDecisions = (questions: ReadonlyArray<DecidedQuestion>): string =>
  resolvedQuestions(questions)
    .map(({ title, decisionMarkdown }) => `- ${title}: ${decisionMarkdown?.replace(/\s+/g, " ")}`)
    .join("\n");

export const describeGlossary = (terms: ReadonlyArray<ContextTerm>): string =>
  terms.map(({ term, definitionMarkdown }) => `- **${term}**: ${definitionMarkdown}`).join("\n");

export interface IdeaContextInput {
  readonly idea: Pick<Idea, "title" | "descriptionMarkdown">;
  readonly questions: ReadonlyArray<DecidedQuestion>;
  readonly glossary: ReadonlyArray<ContextTerm>;
}

/** What every AI task may know about an idea. Discussion threads are added only where needed. */
export const buildIdeaContext = ({ idea, questions, glossary }: IdeaContextInput): string =>
  [
    `# ${idea.title}`,
    section("Description", idea.descriptionMarkdown),
    section("Decisions", describeDecisions(questions)),
    section("Glossary", describeGlossary(glossary)),
  ].join("\n\n");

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
