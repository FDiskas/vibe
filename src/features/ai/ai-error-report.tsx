import type { ErrorDescription } from "@/lib/api";
import { adviseOnAiError } from "./explain-ai-error";

/** The original error of the provider or the browser, already without secrets. */
export const OriginalError = ({
  error: { name, message },
}: {
  readonly error: ErrorDescription;
}) => (
  <pre className="max-h-60 w-full min-w-0 overflow-auto rounded-md bg-muted p-3 font-mono text-xs break-words whitespace-pre-wrap text-foreground">
    {name}: {message}
  </pre>
);

/** Shows a failed AI call in the same way for a job and for the connection test. */
export const AiErrorReport = ({ error }: { readonly error: ErrorDescription }) => (
  <>
    <OriginalError error={error} />
    <p>{adviseOnAiError(error).text}</p>
  </>
);
