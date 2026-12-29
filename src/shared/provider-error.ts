import { z } from "zod";

/** The real cause of a failed AI call, sent from the server to the job log. */
export const providerErrorSchema = z.object({
  name: z.string(),
  message: z.string(),
  status: z.number().nullable(),
});
export type ProviderErrorData = z.infer<typeof providerErrorSchema>;
