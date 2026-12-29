import { completeOpenRouterPkceFromUrl } from "@tanstack/ai-openrouter/pkce";
import { useEffect } from "react";
import { toast } from "sonner";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { useEvolu, type Db } from "@/db/evolu";
import { api } from "@/lib/api";
import { LOCAL_KEYS } from "@/lib/local-keys";
import { useLocalValue } from "@/lib/local-store";
import {
  CLIENT_PROVIDER_IDS,
  defaultCapabilities,
  isClientProvider,
  PROVIDER_IDS,
  PROVIDERS,
  type ModelCapabilities,
  type ProviderId,
} from "@/shared/providers";
import { usePublicConfig } from "@/app/public-config";
import { AccessTokenForm } from "./access-token-form";
import { ClientPanel } from "./client-panel";
import { ConnectionTest } from "./connection-test";
import { KeyPanel } from "./key-panel";
import { ModelPicker } from "./model-picker";
import {
  ANSWER_LANGUAGES,
  resolveAiSetup,
  saveCredential,
  saveSettings,
  useCredentials,
  useSettings,
  type AnswerLanguage,
} from "./setting-store";
import { SettingsBlock } from "./settings-block";

const CAPABILITY_LABELS: Record<keyof ModelCapabilities, string> = {
  webSearch: "Paieška internete",
  structuredOutput: "Struktūruoti atsakymai",
  vision: "Vaizdų supratimas",
};
const CAPABILITIES = Object.keys(CAPABILITY_LABELS) as Array<keyof ModelCapabilities>;

/** Fills in what the provider list knows, and otherwise the best guess for the model. */
const selectModel = (db: Db, provider: ProviderId): void => {
  const model = PROVIDERS[provider].defaultModel;
  saveSettings(db, {
    providerId: provider,
    modelId: model,
    modelCapabilities: defaultCapabilities(provider, model),
  });
};

const learnCapabilities = async (db: Db, secret: string): Promise<void> => {
  const { defaultModel } = PROVIDERS.openrouter;
  const models = await api.ai.listModels({
    provider: "openrouter",
    secret,
    baseUrl: null,
  });
  const known = models.find(({ id }) => id === defaultModel);
  if (known) saveSettings(db, { modelCapabilities: known.capabilities });
};

/** Finishes the OpenRouter sign-in when the browser comes back with a code. */
const useOpenRouterReturn = (): void => {
  const db = useEvolu();
  useEffect(() => {
    if (!new URLSearchParams(location.search).has("code")) return;
    completeOpenRouterPkceFromUrl()
      .then((secret) => {
        if (!secret) return;
        saveCredential(db, {
          provider: "openrouter",
          secret,
          baseUrl: null,
          authKind: "oauth",
        });
        selectModel(db, "openrouter");
        toast.success("Prisijungta per OpenRouter");
        return learnCapabilities(db, secret);
      })
      .catch((error: unknown) =>
        toast.error("Prisijungti nepavyko. Bandykite dar kartą.", {
          description: error instanceof Error ? error.message : String(error),
        }),
      );
  }, [db]);
};

const ProviderSelect = ({ provider }: { readonly provider: ProviderId | null }) => {
  const db = useEvolu();
  const keyProviders = PROVIDER_IDS.filter((id) => !isClientProvider(id));
  return (
    <div className="grid gap-2">
      <Label htmlFor="provider">Tiekėjas</Label>
      <Select value={provider ?? ""} onValueChange={(id) => selectModel(db, id as ProviderId)}>
        <SelectTrigger id="provider" className="w-full">
          <SelectValue placeholder="Pasirinkite" />
        </SelectTrigger>
        <SelectContent>
          <SelectGroup>
            <SelectLabel>Per DI programą (prenumerata)</SelectLabel>
            {CLIENT_PROVIDER_IDS.map((id) => (
              <SelectItem key={id} value={id}>
                {PROVIDERS[id].label}
              </SelectItem>
            ))}
          </SelectGroup>
          <SelectGroup>
            <SelectLabel>Per API (mokama už naudojimą)</SelectLabel>
            {keyProviders.map((id) => (
              <SelectItem key={id} value={id}>
                {PROVIDERS[id].label}
              </SelectItem>
            ))}
          </SelectGroup>
        </SelectContent>
      </Select>
    </div>
  );
};

export const AiTab = () => {
  const db = useEvolu();
  const settings = useSettings();
  const credentials = useCredentials();
  const { accessTokenRequired } = usePublicConfig();
  const accessToken = useLocalValue(LOCAL_KEYS.accessToken);
  useOpenRouterReturn();

  const { providerId, modelId, answerLanguage } = settings;
  const setup = resolveAiSetup(settings, credentials);
  const credential = credentials.find(({ provider }) => provider === providerId) ?? null;
  const capabilities =
    settings.modelCapabilities ?? (providerId && defaultCapabilities(providerId, modelId));
  const canListModels =
    providerId !== null && (isClientProvider(providerId) || credential !== null);

  return (
    <div className="grid min-w-0 gap-4">
      {accessTokenRequired && (
        <SettingsBlock
          title="Serverio prieiga"
          info="Šis serveris leidžia naudoti DI tik žinantiems raktą. Jis lieka tik šiame įrenginyje."
        >
          {accessToken && <p className="text-sm text-muted-foreground">Raktas įrašytas.</p>}
          <AccessTokenForm />
        </SettingsBlock>
      )}
      <SettingsBlock
        title="DI tiekėjas"
        info="Raktai sinchronizuojami tarp jūsų įrenginių visiškai užšifruoti. Serveris juos gauna tik užklausos metu ir nesaugo. Jie niekada nepatenka į logus, eksportus ir atsargines kopijas."
      >
        <ProviderSelect provider={providerId} />
        {providerId !== null &&
          (isClientProvider(providerId) ? (
            <ClientPanel provider={providerId} />
          ) : (
            <KeyPanel key={providerId} provider={providerId} credential={credential} />
          ))}
      </SettingsBlock>
      {canListModels && (
        <SettingsBlock title="Modelis">
          <ModelPicker
            credential={{
              provider: providerId,
              secret: credential?.secret ?? "",
              baseUrl: credential?.baseUrl ?? null,
            }}
            model={modelId}
            onPick={(model, picked) =>
              saveSettings(db, { modelId: model, modelCapabilities: picked })
            }
          />
          {capabilities && (
            <fieldset className="grid">
              <legend className="text-sm font-medium">Modelio galimybės</legend>
              {CAPABILITIES.map((key) => (
                <Label key={key} className="min-h-11 cursor-pointer justify-between font-normal">
                  {CAPABILITY_LABELS[key]}
                  <Switch
                    checked={capabilities[key]}
                    onCheckedChange={(checked) =>
                      saveSettings(db, {
                        modelCapabilities: { ...capabilities, [key]: checked },
                      })
                    }
                  />
                </Label>
              ))}
            </fieldset>
          )}
          {setup ? (
            <ConnectionTest key={`${providerId}:${modelId}`} setup={setup} />
          ) : (
            <p className="text-sm text-muted-foreground">
              Pasirinkite modelį, kad DI pradėtų veikti.
            </p>
          )}
        </SettingsBlock>
      )}
      <SettingsBlock title="Atsakymų kalba">
        <Select
          value={answerLanguage}
          onValueChange={(language) =>
            saveSettings(db, { answerLanguage: language as AnswerLanguage })
          }
        >
          <SelectTrigger aria-label="Atsakymų kalba" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {Object.entries(ANSWER_LANGUAGES).map(([language, label]) => (
              <SelectItem key={language} value={language}>
                {label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </SettingsBlock>
    </div>
  );
};
