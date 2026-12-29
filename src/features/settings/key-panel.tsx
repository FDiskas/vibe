import { CheckIcon, ExternalLinkIcon, KeyRoundIcon, LogInIcon, Trash2Icon } from "lucide-react";
import { useState, type ReactNode } from "react";
import { ActionButton } from "@/components/action-button";
import { Disclosure } from "@/components/disclosure";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useEvolu } from "@/db/evolu";
import type { Credential } from "@/db/rows";
import { confirm } from "@/lib/confirm";
import { PROVIDERS, type ProviderId } from "@/shared/providers";
import { notifySuccess } from "@/lib/notify";
import { beginOpenRouterSignIn } from "./open-router-sign-in";
import { deleteCredential, saveCredential } from "./setting-store";
import { openKeyPage } from "./sign-in-window";

const VISIBLE_KEY_CHARS = 4;
const MIN_MASKED_LENGTH = 12;

/** Shows only the end of a key, and nothing of a short one. */
export const maskSecret = (secret: string): string =>
  secret.length < MIN_MASKED_LENGTH ? "••••••••" : `••••••••${secret.slice(-VISIBLE_KEY_CHARS)}`;

interface KeyPanelProps {
  readonly provider: ProviderId;
  readonly credential: Credential | null;
}

const StoredKey = ({ provider, credential }: { provider: ProviderId; credential: Credential }) => {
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

interface WayInProps {
  readonly title: string;
  readonly instruction: string;
  readonly children: ReactNode;
}

const WayIn = ({ title, instruction, children }: WayInProps) => (
  <section className="grid min-w-0 gap-3 rounded-md border p-3">
    <div className="grid gap-1">
      <h3 className="text-sm leading-snug font-medium">{title}</h3>
      <p className="text-sm text-muted-foreground">{instruction}</p>
    </div>
    {children}
  </section>
);

const SignInWay = ({ label, isConnected }: { label: string; isConnected: boolean }) => (
  <WayIn
    title={`Prisijungimas per ${label}`}
    instruction="Atsidarys tiekėjo langas. Prisijunkite ir leiskite prieigą – raktas įsirašys pats."
  >
    <Button
      variant={isConnected ? "outline" : "default"}
      className="justify-self-start"
      onClick={() => void beginOpenRouterSignIn()}
    >
      <LogInIcon />
      Prisijungti per {label}
    </Button>
  </WayIn>
);

const ApiKeyWay = ({ provider, credential }: KeyPanelProps) => {
  const db = useEvolu();
  const { label, keyUrl, needsBaseUrl } = PROVIDERS[provider];
  const [secret, setSecret] = useState("");
  const [baseUrl, setBaseUrl] = useState(credential?.baseUrl ?? "");
  const isUrlValid = !needsBaseUrl || URL.canParse(baseUrl.trim());
  const missingKey = !needsBaseUrl && secret.trim() === "" ? "Įklijuokite raktą" : null;

  const save = (): void => {
    saveCredential(db, {
      provider,
      secret: secret.trim() || (credential?.secret ?? ""),
      baseUrl: needsBaseUrl ? baseUrl.trim().replace(/\/+$/, "") : null,
      authKind: "api-key",
    });
    setSecret("");
    notifySuccess("Prieiga išsaugota");
  };

  return (
    <WayIn
      title="API raktas"
      instruction={
        needsBaseUrl
          ? "Įrašykite paslaugos adresą ir raktą, jei jo reikia."
          : "Tiekėjo puslapyje sukurkite raktą, nukopijuokite jį ir įklijuokite čia."
      }
    >
      {keyUrl && (
        <Button
          variant="outline"
          className="h-auto min-h-11 justify-self-start whitespace-normal"
          onClick={() => openKeyPage(keyUrl)}
        >
          <ExternalLinkIcon />
          Atidaryti {label} raktų puslapį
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
            <p className="text-sm text-muted-foreground">
              Ši paslauga turi leisti užklausas iš naršyklės (CORS).
            </p>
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
        <div className="flex flex-wrap items-center gap-2">
          <ActionButton
            type="submit"
            disabledReason={isUrlValid ? missingKey : "Įrašykite visą adresą"}
          >
            <KeyRoundIcon />
            {needsBaseUrl ? "Įrašyti prieigą" : "Įrašyti raktą"}
          </ActionButton>
        </div>
      </form>
    </WayIn>
  );
};

/** Each way in has its own title, instruction and button, so a button does what it says. */
export const KeyPanel = ({ provider, credential }: KeyPanelProps) => {
  const { label, signIn } = PROVIDERS[provider];
  const waysIn = (
    <div className="grid min-w-0 gap-4">
      {signIn === "openrouter" && <SignInWay label={label} isConnected={credential !== null} />}
      <ApiKeyWay provider={provider} credential={credential} />
    </div>
  );
  if (!credential) return waysIn;
  return (
    <div className="grid min-w-0 gap-1">
      <StoredKey provider={provider} credential={credential} />
      <Disclosure title="Keisti prieigą">{waysIn}</Disclosure>
    </div>
  );
};
