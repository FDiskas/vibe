import { describe, expect, test } from "bun:test";
import { adviseOnAiError } from "@/features/ai/explain-ai-error";

const adviceFor = (message: string, name = "Error"): string =>
  adviseOnAiError({ name, message }).text;

describe("adviseOnAiError", () => {
  test.each([
    ["429 You exceeded your current quota, please check your plan and billing details.", "likučio"],
    ["429 Quota exceeded. Please retry in 35.2s.", "Per daug užklausų"],
    ["429 Rate limit reached for requests", "Per daug užklausų"],
    ["402 This request requires more credits, or fewer max_tokens.", "likučio"],
    ["400 Your credit balance is too low", "likučio"],
    ["400 'response_format' of type 'json_schema' is not supported with this model.", "nepalaiko"],
    ["User location is not supported for the API use.", "jūsų šalyje"],
    ["401 Fake refusal", "nepriėmė rakto"],
    ['{"error":{"code":401,"message":"Fake refusal"}}', "nepriėmė rakto"],
    ["404 No endpoints found for this model", "nerado šio modelio"],
    ["400 This model's maximum context length is 8192 tokens.", "per ilgas"],
    ["529 Overloaded", "perkrauta"],
    ["Failed to fetch", "nepasiekiamas"],
  ])("%s", (message, expected) => {
    expect(adviceFor(message)).toContain(expected);
  });

  test("reads the status from the end of the name", () => {
    expect(adviceFor("Fake refusal", "HTTP 401")).toContain("nepriėmė rakto");
  });

  test("an invalid answer wins over the words inside it", () => {
    expect(adviceFor("quota: expected string", "InvalidAiAnswerError")).toContain("formatu");
  });

  test("does not guess a limit when the reason is unknown", () => {
    const { text, isFixedInSettings } = adviseOnAiError({ name: "Error", message: "400 Oops" });
    expect(text).toContain("Patikrinkite ryšį");
    expect(isFixedInSettings).toBe(true);
  });

  test("a broken connection is not fixed in the settings", () => {
    const { isFixedInSettings } = adviseOnAiError({
      name: "TypeError",
      message: "Failed to fetch",
    });
    expect(isFixedInSettings).toBe(false);
  });
});
