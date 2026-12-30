import { Marked, type Tokens } from "marked";
import { escapeHtml } from "./entities";
import { flatBlocks } from "./flat-blocks";
import { MARKDOWN_OPTIONS } from "./markdown-options";
import { withoutStrayMarks } from "./stray-marks";

const LINE_BREAK = "<br>";
const REPEATED_BREAKS = /(?:\s*<br>\s*)+/g;
const OUTER_BREAKS = /^<br>|<br>$/g;

const itemMark = ({ ordered, start, items }: Tokens.List, index: number): string => {
  if (items[index]?.task) return "";
  return ordered ? `${Number(start || 1) + index}. ` : "• ";
};

const inlineMarked = new Marked<string, string>({
  ...MARKDOWN_OPTIONS,
  renderer: {
    // A label such as "> 18 metų" is more often a comparison than a quote, so the sign stays.
    ...flatBlocks({ lineBreak: LINE_BREAK, quoteMark: "&gt; ", itemMark }),
    code: ({ text }) =>
      `<code>${escapeHtml(text).replaceAll("\n", LINE_BREAK)}</code>${LINE_BREAK}`,
    checkbox: ({ checked }) => (checked ? "☑ " : "☐ "),
    image: ({ text }) => escapeHtml(text),
    html: ({ text, block }) => (block ? text + LINE_BREAK : text),
    text(token) {
      if ("tokens" in token && token.tokens) return this.parser.parseInline(token.tokens);
      if (token.type === "escape") return escapeHtml(token.text);
      // The default renderer knows which entities of the text are already escaped.
      return false;
    },
  },
  walkTokens: (token) => {
    // The words of a bare address are the address, so no sign of it is a mark.
    if (token.type === "link" && token.autolink)
      token.tokens = [{ type: "escape", raw: token.raw, text: token.text }];
    if (token.type === "text" && !token.tokens) token.text = withoutStrayMarks(token.text);
  },
});

/** HTML that needs no block around it. It is not sanitized yet, so only the renderer may use it. */
export const toInlineHtml = (markdown: string): string =>
  inlineMarked
    .parse(markdown.trim(), { async: false })
    .trim()
    .replace(REPEATED_BREAKS, LINE_BREAK)
    .replace(OUTER_BREAKS, "");
