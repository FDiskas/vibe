import { useQuery } from "@tanstack/react-query";
import { CircleCheckIcon, CircleXIcon, RefreshCwIcon } from "lucide-react";
import { CopyIconButton } from "@/components/copy-button";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { apiQuery } from "@/lib/api";
import type { ClientStatus } from "@/shared/ai-contract";
import { PROVIDERS, type ClientProviderId } from "@/shared/providers";

const STATE_TEXT: Record<ClientStatus["state"], string> = {
  ready: "Prisijungta serveryje",
  "signed-out": "Dar neprisijungta",
  "not-installed": "Serveryje nėra šios programos",
  disabled: "Išjungta, kol serveryje nenustatytas APP_ACCESS_TOKEN",
};

const Command = ({ text }: { readonly text: string }) => (
  <div className="flex min-w-0 items-center gap-1 rounded-md bg-muted pl-3">
    <code className="min-w-0 flex-1 overflow-x-auto font-mono text-sm whitespace-nowrap">
      {text}
    </code>
    <CopyIconButton text={text} label="Kopijuoti komandą" />
  </div>
);

/** Shows whether the official client on the server is signed in, and how to sign in. */
export const ClientPanel = ({ provider }: { readonly provider: ClientProviderId }) => {
  const { data, isPending, isError, isFetching, refetch } = useQuery(
    apiQuery.ai.clientStatus.queryOptions(),
  );
  if (isPending) return <Skeleton className="h-11 w-full" />;
  const state = data?.find((status) => status.provider === provider)?.state;
  const isReady = state === "ready";
  const Icon = isReady ? CircleCheckIcon : CircleXIcon;
  return (
    <div className="grid min-w-0 gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p role="status" className="flex items-center gap-2 text-sm">
          <Icon className={isReady ? "size-4 text-primary" : "size-4 text-muted-foreground"} />
          {isError || !state ? "Nepavyko patikrinti serverio" : STATE_TEXT[state]}
        </p>
        <Button variant="outline" disabled={isFetching} onClick={() => refetch()}>
          <RefreshCwIcon />
          Tikrinti
        </Button>
      </div>
      {state === "signed-out" && (
        <div className="grid min-w-0 gap-2 text-sm text-muted-foreground">
          <p>
            Vieną kartą paleiskite programos konteinerio terminale ir prisijunkite savo paskyra:
          </p>
          <Command text={PROVIDERS[provider].loginCommand ?? ""} />
        </div>
      )}
    </div>
  );
};
