import type { VerificationItem } from "@/db/rows";
import { comparePositions } from "@/db/values";
import { buildIdeaContext, type IdeaContextInput } from "@/features/ai/idea-context";
import { VERIFICATION_STATUSES } from "@/shared/statuses";
import { FINDINGS_EXAMPLE } from "./findings";

/** Waiting items come first and done items last. */
const STATUS_ORDER = { waiting: 0, rejected: 1, done: 2 } satisfies Record<
  (typeof VERIFICATION_STATUSES)[number],
  number
>;

export const sortVerificationItems = <Item extends Pick<VerificationItem, "status" | "position">>(
  items: ReadonlyArray<Item>,
): Item[] =>
  items.toSorted(
    (a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status] || comparePositions(a, b),
  );

export const buildTestingPrompt = (
  context: IdeaContextInput,
  implementationUrl: string,
): string => `You are an experienced tester and UI/UX expert. Test the finished product below.

URL: ${implementationUrl}

Work only from this document. Open the product in a browser and try it as a new user.

## What to check

1. Every decision and every statement of the description. Report each place where the product differs.
2. The interface: hierarchy, alignment, spacing, text density, empty and error states, touch targets of at least 44px, first-time clarity, controls that do what their labels say, truncated text, a horizontal scrollbar on any screen, and mobile width.

## How to report

Return only JSON in this format. Write one finding per problem, in Lithuanian. Return an empty list when you find no problem. Do not report anything that you did not see yourself.

\`\`\`json
${FINDINGS_EXAMPLE}
\`\`\`

Each \`fixPrompt\` must be clear without the other findings.

---

${buildIdeaContext(context)}
`;

type FixItem = Pick<
  VerificationItem,
  "title" | "detailMarkdown" | "fixPromptMarkdown" | "status" | "position"
>;

/** Falls back to the detail, so a manual item without a fix prompt is not lost. */
export const fixPromptOf = ({
  title,
  detailMarkdown,
  fixPromptMarkdown,
}: Omit<FixItem, "status" | "position">): string =>
  fixPromptMarkdown.trim() || detailMarkdown.trim() || title;

export const waitingItems = <Item extends FixItem>(items: ReadonlyArray<Item>): Item[] =>
  sortVerificationItems(items).filter(({ status }) => status === "waiting");

export const buildCombinedFixPrompt = (items: ReadonlyArray<FixItem>): string =>
  waitingItems(items)
    .map((item, index) => `${index + 1}. ${item.title}\n\n${fixPromptOf(item)}`)
    .join("\n\n");
