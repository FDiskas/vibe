import type { Processor, RawImage } from "@huggingface/transformers";

/** The processors of these families take the images before the text. The others take the text first. */
const IMAGES_FIRST: ReadonlySet<string> = new Set([
  "lfm2_vl",
  "lfm3_vl",
  "lighton_ocr",
  "llava",
  "llava_onevision",
  "mistral3",
  "paligemma",
]);

interface VisionPrompt {
  readonly prompt: string;
  readonly images: RawImage[];
  readonly modelType: string | null | undefined;
}

/** The template already wrote the start token, and with images the tokenizer adds one of its own. */
const withoutStartToken = ({ tokenizer }: Processor, prompt: string): string => {
  const start = tokenizer?.bos_token;
  const isAddedAgain = Boolean(start) && Boolean(tokenizer?.encode("").length);
  return start && isAddedAgain && prompt.startsWith(start) ? prompt.slice(start.length) : prompt;
};

/** Turns a prompt into the numbers for the model, in the order that its processor expects. */
export const prepareInputs = async (
  processor: Processor,
  { prompt, images, modelType }: VisionPrompt,
) => {
  if (images.length === 0) return processor.tokenizer!(prompt, { add_special_tokens: false });
  const text = withoutStartToken(processor, prompt);
  return modelType && IMAGES_FIRST.has(modelType)
    ? processor(images, text)
    : processor(text, images);
};
