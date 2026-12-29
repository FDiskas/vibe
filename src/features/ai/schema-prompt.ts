import { usesStructuredOutput, type CompletionRequest } from "./ai-request";

const INTRO = "Answer with JSON that matches this JSON Schema:";
/** The block always stands last. The second form is from debug entries of older versions. */
const SCHEMA_BLOCK =
  /\n\n(?:Answer with JSON that matches this JSON Schema:|Answer with one JSON object only, without a code fence\.)[\s\S]*$/;

/**
 * Names the schema in the system prompt only for a model without structured output, for example a
 * local one. For all others the provider enforces the schema, and a second copy only costs tokens.
 */
export const withSchemaOnce = (
  system: string,
  request: Pick<CompletionRequest, "output" | "capabilities">,
): string => {
  const instructions = system.replace(SCHEMA_BLOCK, "");
  return request.output === null || usesStructuredOutput(request)
    ? instructions
    : `${instructions}\n\n${INTRO}\n${JSON.stringify(request.output.schema)}`;
};
