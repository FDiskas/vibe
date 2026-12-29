import { describe, expect, test } from "bun:test";
import type { Processor, RawImage } from "@huggingface/transformers";
import { prepareInputs } from "@/features/local/vision-input";

const IMAGE = {} as RawImage;

/** Returns its own arguments, so a test sees their order. */
const fakeProcessor = (startTokenIds: number[]): Processor => {
  const tokenizer = Object.assign((...args: unknown[]) => ({ tokenizer: args }), {
    bos_token: "<bos>",
    encode: () => startTokenIds,
  });
  return Object.assign(async (...args: unknown[]) => ({ processor: args }), {
    tokenizer,
  }) as unknown as Processor;
};

describe("the inputs of a model that understands images", () => {
  test("text alone goes to the tokenizer, because processors take options in different places", async () => {
    const inputs: unknown = await prepareInputs(fakeProcessor([2]), {
      prompt: "<bos>Hi",
      images: [],
      modelType: "gemma4",
    });
    expect(inputs).toEqual({ tokenizer: ["<bos>Hi", { add_special_tokens: false }] });
  });
  test("the start token is not there twice", async () => {
    const request = { prompt: "<bos>Hi", images: [IMAGE], modelType: "gemma4" };
    const added: unknown = await prepareInputs(fakeProcessor([2]), request);
    expect(added).toEqual({ processor: ["Hi", [IMAGE]] });
    const kept: unknown = await prepareInputs(fakeProcessor([]), request);
    expect(kept).toEqual({ processor: ["<bos>Hi", [IMAGE]] });
  });
  test("some families take the images first", async () => {
    const inputs: unknown = await prepareInputs(fakeProcessor([]), {
      prompt: "Hi",
      images: [IMAGE],
      modelType: "lfm2_vl",
    });
    expect(inputs).toEqual({ processor: [[IMAGE], "Hi"] });
  });
});
