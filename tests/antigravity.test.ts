import { describe, expect, test } from "bun:test";
import { buildAgentFile, parseEvents, parseModels } from "@/server/ai/clients/antigravity";

const output = { name: "answer", schema: { type: "object" } };
const toolsLine = (file: string) => file.split("\n").find((line) => line.startsWith("tools:"));

describe("the agent file", () => {
  test("gives no tools to a plain request", () => {
    const file = buildAgentFile({
      system: "Tu esi asistentas.",
      output: null,
      webSearch: false,
    });
    expect(toolsLine(file)).toBe("tools: []");
    expect(file).toContain("excludeDefaultComponents: true");
    expect(file).toEndWith("---\n\nTu esi asistentas.\n");
  });
  test("adds only the tools that the request needs", () => {
    const file = buildAgentFile({ system: "S", output, webSearch: true });
    expect(toolsLine(file)).toBe('tools: ["search_web","finish"]');
  });
});

describe("the event stream", () => {
  const id = "17b00d6a-68ec-462f-b2e3-47577e4c86e6";
  const init = `{"event":"init","conversation_id":"${id}","init":{"tools":[]}}`;
  const success =
    '{"event":"result","result":{"status":"SUCCESS","response":"{}\\n","structured_output":{"answer":"ąčę"}}}';

  test("gives the final result between other events", () => {
    const { conversationId, result } = parseEvents(`${init}\nnot json\n${success}\n`);
    expect(conversationId).toBe(id);
    expect(result?.structured_output).toEqual({ answer: "ąčę" });
  });
  test("keeps the conversation id of a stopped run", () => {
    expect(parseEvents(init)).toEqual({ conversationId: id, result: null });
  });
  test("ignores an id that could point to another folder", () => {
    const event = '{"event":"init","conversation_id":"../../secrets"}';
    expect(parseEvents(event).conversationId).toBeNull();
  });
  test("accepts empty output", () => {
    expect(parseEvents("")).toEqual({ conversationId: null, result: null });
  });
});

test.each(["\t", "            "])("the model list accepts %j between the columns", (gap) => {
  const stdout = `Fetching available models...\ngemini-4-neon-high${gap}Gemini Neon (High)\r\n\n`;
  expect(parseModels(stdout)).toEqual([{ id: "gemini-4-neon-high", label: "Gemini Neon (High)" }]);
});
