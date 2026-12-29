import {
  AppName,
  createEvoluApp,
  createQueryBuilder,
  WebSocketUrl,
  type EvoluApp,
} from "@evolu/common";
import type { AppOwnerEvolu } from "@evolu/common/local-first";
import { createEvoluBinding } from "@evolu/react";
import { createEvoluDeps } from "@evolu/react-web";
import { createRun } from "@evolu/web";
import { Schema, type AppSchema } from "./schema";

export type Db = AppOwnerEvolu<AppSchema>;
export type App = EvoluApp<AppSchema>;

export const run = createRun(createEvoluDeps());
export const createQuery = createQueryBuilder(Schema);

export const {
  EvoluAppProvider,
  useAppOwners,
  useEvolu,
  useEvoluApp,
  useOwnerSyncStatus,
  useQueries,
  useQuery,
} = createEvoluBinding<AppSchema>();

export interface StartOptions {
  readonly relayUrl: string | null;
  /** False while a pairing link waits, so the device does not get an empty account first. */
  readonly createFirstAppOwner: boolean;
}

export const startEvoluApp = ({ relayUrl, createFirstAppOwner }: StartOptions): Promise<App> =>
  run.orThrow(
    createEvoluApp(Schema, {
      appName: AppName.orThrow("vibe-idejos"),
      auth: { type: "InstantStart" },
      createFirstAppOwner,
      transports: relayUrl ? [{ type: "WebSocket", url: WebSocketUrl.orThrow(relayUrl) }] : [],
      indexes: (create) => [
        create("questionIdea").on("question").column("ideaId"),
        create("commentQuestion").on("comment").column("questionId"),
        create("ideaCommentIdea").on("ideaComment").column("ideaId"),
        create("glossaryIdea").on("glossaryTerm").column("ideaId"),
        create("conflictIdea").on("conflict").column("ideaId"),
        create("verificationIdea").on("verificationItem").column("ideaId"),
        create("proposalIdea").on("proposal").column("ideaId"),
        create("technologyIdea").on("technologyItem").column("ideaId"),
        create("attachmentIdea").on("attachment").column("ideaId"),
        create("chunkAttachment").on("attachmentChunk").column("attachmentId"),
        create("jobIdea").on("jobLog").column("ideaId"),
      ],
    }),
  );
