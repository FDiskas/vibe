import { Disclosure } from "@/components/disclosure";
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

/**
 * Shows a failed AI call in the same way for a job and for the connection test. The plain reason
 * comes first. The original text starts open only when the app does not know the reason.
 */
export const AiErrorReport = ({ error }: { readonly error: ErrorDescription }) => {
  const { text, isKnown } = adviseOnAiError(error);
  return (
    <>
      <p>{text}</p>
      <Disclosure title="Klaidos tekstas" className="w-full" open={!isKnown}>
        <OriginalError error={error} />
      </Disclosure>
    </>
  );
};
