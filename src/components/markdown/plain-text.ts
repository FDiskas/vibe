import { Marked } from "marked";
import { decodeEntities } from "./entities";
import { flatBlocks } from "./flat-blocks";
import { MARKDOWN_OPTIONS } from "./markdown-options";
import { withoutStrayMarks } from "./stray-marks";

const CODE_ELEMENT = /<(script|style)\b[\s\S]*?<\/\1>/gi;
const TAG = /<[^>]+>/g;

const plainMarked = new Marked<string, string>({
  ...MARKDOWN_OPTIONS,
  renderer: {
    ...flatBlocks({ lineBreak: "\n", quoteMark: "", itemMark: () => "" }),
    // A fenced block is no prose, but a line can be indented by accident.
    code: ({ text, codeBlockStyle }) => (codeBlockStyle === "indented" ? `${text}\n` : "\n"),
    html: ({ text, block }) =>
      block ? decodeEntities(text.replace(CODE_ELEMENT, " ").replace(TAG, " ")) + "\n" : "",
    strong({ tokens }) {
      return this.parser.parseInline(tokens);
    },
    em({ tokens }) {
      return this.parser.parseInline(tokens);
    },
    del({ tokens }) {
      return this.parser.parseInline(tokens);
    },
    link({ text, tokens, autolink }) {
      return autolink ? text : this.parser.parseInline(tokens);
    },
    codespan: ({ text }) => text,
    br: () => "\n",
    checkbox: () => "",
    image: () => "",
    text(token) {
      if ("tokens" in token && token.tokens) return this.parser.parseInline(token.tokens);
      return token.type === "escape" ? token.text : decodeEntities(withoutStrayMarks(token.text));
    },
  },
});

/** The words of a text on one line, for excerpts, names of controls and other plain places. */
export const toPlainText = (markdown: string): string =>
  plainMarked.parse(markdown, { async: false }).replace(/\s+/g, " ").trim();
