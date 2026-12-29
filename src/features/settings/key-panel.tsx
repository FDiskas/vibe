import { startOpenRouterPkceLogin } from "@tanstack/ai-openrouter/pkce";
import { CheckIcon, ExternalLinkIcon, KeyRoundIcon, LogInIcon, Trash2Icon } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { settingsPath } from "@/app/router";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useEvolu } from "@/db/evolu";
import type { Credential } from "@/db/rows";
import { confirm } from "@/lib/confirm";
import { PROVIDERS, type KeyProviderId } from "@/shared/providers";
import { deleteCredential, saveCredential } from "./setting-store";

const VISIBLE_KEY_CHARS = 4;
const MIN_MASKED_LENGTH = 12;

/** Shows only the end of a key, and nothing of a short one. */
export const maskSecret = (secret: string): string =>
  secret.length < MIN_MASKED_LENGTH ? "••••••••" : `••••••••${secret.slice(-VISIBLE_KEY_CHARS)}`;

interface KeyPanelProps {
  readonly provider: KeyProviderId;
  readonly credential: Credential | null;
}

const StoredKey = ({
  provider,
  credential,
}: {
  provider: KeyProviderId;
  credential: Credential;
}) => {
  const db = useEvolu();
  const { secret, authKind } = credential;
  const { label } = PROVIDERS[provider];
  const remove = async (): Promise<void> => {
    const isConfirmed = await confirm({
      title: `Ištrinti „${label}“ raktą?`,
      description:
        "Raktas dings visuose jūsų įrenginiuose. Kad jis tikrai nebeveiktų, panaikinkite jį ir tiekėjo puslapyje.",
      actionLabel: "Ištrinti raktą",
      isDestructive: true,
    });
    if (isConfirmed) deleteCredential(db, credential);
  };
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-1">
      <p className="flex min-w-0 items-center gap-2 text-sm">
        <CheckIcon className="size-4 shrink-0 text-primary" />
        <span>{authKind === "oauth" ? "Prisijungta" : "Raktas"}</span>
        <code className="font-mono text-muted-foreground">
          {secret ? maskSecret(secret) : "be rakto"}
        </code>
      </p>
      <Button variant="ghost" onClick={remove}>
        <Trash2Icon />
        Ištrinti
      </Button>
    </div>
  );
};

export const KeyPanel = ({ provider, credential }: KeyPanelProps) => {
  const db = useEvolu();
  const { keyUrl, supportsOAuth, needsBaseUrl } = PROVIDERS[provider];
  const [secret, setSecret] = useState("");
  const [baseUrl, setBaseUrl] = useState(credential?.baseUrl ?? "");
  const isUrlValid = !needsBaseUrl || URL.canParse(baseUrl.trim());
  const hasInput = needsBaseUrl ? baseUrl.trim() !== "" : secret.trim() !== "";

  const save = (): void => {
    saveCredential(db, {
      provider,
      secret: secret.trim() || (credential?.secret ?? ""),
      baseUrl: needsBaseUrl ? baseUrl.trim().replace(/\/+$/, "") : null,
      authKind: "api-key",
    });
    setSecret("");
    toast.success("Prieiga išsaugota");
  };

  return (
    <div className="grid min-w-0 gap-4">
      {credential && <StoredKey provider={provider} credential={credential} />}
      {supportsOAuth && (
        <Button
          variant={credential ? "outline" : "default"}
          className="justify-self-start"
          onClick={() =>
            startOpenRouterPkceLogin({
              callbackUrl: `${location.origin}${settingsPath("ai")}`,
            })
          }
        >
          <LogInIcon />
          Prisijungti per {PROVIDERS[provider].label}
        </Button>
      )}
      <form
        className="grid gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          save();
        }}
      >
        {needsBaseUrl && (
          <div className="grid gap-2">
            <Label htmlFor="base-url">Adresas</Label>
            <Input
              id="base-url"
              inputMode="url"
              autoComplete="off"
              placeholder="https://pavyzdys.lt/v1"
              value={baseUrl}
              aria-invalid={baseUrl !== "" && !isUrlValid}
              onChange={(event) => setBaseUrl(event.target.value)}
            />
          </div>
        )}
        <div className="grid gap-2">
          <Label htmlFor="api-key">{credential ? "Naujas API raktas" : "API raktas"}</Label>
          <Input
            id="api-key"
            type="password"
            autoComplete="off"
            value={secret}
            onChange={(event) => setSecret(event.target.value)}
          />
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="submit" variant="outline" disabled={!hasInput || !isUrlValid}>
            <KeyRoundIcon />
            Įrašyti
          </Button>
          {keyUrl && (
            <Button variant="ghost" asChild>
              <a href={keyUrl} target="_blank" rel="noopener noreferrer">
                <ExternalLinkIcon />
                Gauti raktą
              </a>
            </Button>
          )}
        </div>
      </form>
    </div>
  );
};
