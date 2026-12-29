import type { CompletionRequest, ModelListing } from "@/shared/ai-contract";

export interface RunScope {
  /** An empty folder that exists only for this request. */
  readonly workspace: string;
  readonly signal: AbortSignal | undefined;
}

/** An official, unmodified AI program that uses the owner's own subscription login. */
export interface ClientProgram {
  readonly executable: string;
  /** Exits with 0 only when the owner is signed in. */
  readonly statusCommand: ReadonlyArray<string>;
  readonly complete: (request: CompletionRequest, scope: RunScope) => Promise<string>;
  readonly listModels: () => Promise<Array<Pick<ModelListing, "id" | "label">>>;
}
