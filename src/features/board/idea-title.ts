import { toPlainText } from "@/components/markdown/plain-text";
import { shortenText } from "@/lib/text";

const TITLE_CHARS = 60;

/** The first sentence names the idea until Amber finds a shorter title, and also without AI. */
export const titleFromText = (text: string): string => {
  const [firstLine = ""] = text.trim().split("\n");
  const [sentence = ""] = toPlainText(firstLine).split(/(?<=[.!?])\s/);
  return shortenText(sentence.replace(/[.!?]+$/, ""), TITLE_CHARS);
};
