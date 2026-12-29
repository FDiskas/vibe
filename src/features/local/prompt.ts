import type { LocalInput } from "./worker-messages";

type Part = { type: "image" } | { type: "text"; text: string };
interface Message {
  role: "system" | "user";
  content: string | Part[];
}
type Template = (
  messages: Message[],
  options: { add_generation_prompt: true; enable_thinking: false },
) => unknown;

const OPTIONS = { add_generation_prompt: true, enable_thinking: false } as const;

const userContent = (text: string, { images }: LocalInput): string | Part[] =>
  images.length === 0
    ? text
    : [...images.map((): Part => ({ type: "image" })), { type: "text", text }];

/** Some chat templates refuse a system message. Its text then goes in front of the user's. */
export const buildPrompt = (input: LocalInput, applyTemplate: Template): string => {
  const { system, user } = input;
  try {
    return String(
      applyTemplate(
        [
          { role: "system", content: system },
          { role: "user", content: userContent(user, input) },
        ],
        OPTIONS,
      ),
    );
  } catch {
    const content = userContent(`${system}\n\n${user}`, input);
    return String(applyTemplate([{ role: "user", content }], OPTIONS));
  }
};
