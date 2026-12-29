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
import { listProviderModels } from "@/features/ai/ask-provider";
import { describeError } from "@/lib/api";
import {
  defaultCapabilities,
  PROVIDER_IDS,
  PROVIDERS,
  type ModelCapabilities,
  type ProviderId,
} from "@/shared/providers";
import { ConnectionTest } from "./connection-test";
import { KeyPanel } from "./key-panel";
import { ModelPicker } from "./model-picker";
import { beginOpenRouterSignIn, useOpenRouterSignIn } from "./open-router-sign-in";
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

/** The model list knows better than a guess what the chosen model can do. */
const learnCapabilities = async (db: Db, secret: string): Promise<void> => {
  const { defaultModel } = PROVIDERS.openrouter;
  const models = await listProviderModels({ provider: "openrouter", secret, baseUrl: null });
  const known = models.find(({ id }) => id === defaultModel);
  if (known) saveSettings(db, { modelCapabilities: known.capabilities });
};

const connectOpenRouter = (db: Db, secret: string): void => {
  saveCredential(db, { provider: "openrouter", secret, baseUrl: null, authKind: "oauth" });
  selectModel(db, "openrouter");
  toast.success("Prisijungta per OpenRouter");
  learnCapabilities(db, secret).catch((error: unknown) =>
    toast.error("Nepavyko gauti modelio galimybių.", {
      description: describeError(error).message,
    }),
  );
};

const reportSignInFailure = (error: unknown): void => {
  toast.error("Prisijungti nepavyko. Bandykite dar kartą.", {
    description: describeError(error).message,
  });
};

const PROVIDER_GROUPS = [
  { signIn: "openrouter", label: "Claude, GPT ir Gemini vienu prisijungimu" },
  { signIn: "key", label: "Su savo raktu" },
] as const;

interface ProviderSelectProps {
  readonly provider: ProviderId | null;
  readonly connected: ReadonlySet<ProviderId>;
}

const ProviderSelect = ({ provider, connected }: ProviderSelectProps) => {
  const db = useEvolu();
  const pick = (id: ProviderId): void => {
    selectModel(db, id);
    if (PROVIDERS[id].signIn === "openrouter" && !connected.has(id)) void beginOpenRouterSignIn();
  };
  return (
    <div className="grid gap-2">
      <Label htmlFor="provider">Tiekėjas</Label>
      <Select value={provider ?? ""} onValueChange={(id) => pick(id as ProviderId)}>
        <SelectTrigger id="provider" className="w-full">
          <SelectValue placeholder="Pasirinkite" />
        </SelectTrigger>
        <SelectContent>
          {PROVIDER_GROUPS.map(({ signIn, label }) => (
            <SelectGroup key={signIn}>
              <SelectLabel>{label}</SelectLabel>
              {PROVIDER_IDS.filter((id) => PROVIDERS[id].signIn === signIn).map((id) => (
                <SelectItem key={id} value={id}>
                  {PROVIDERS[id].label}
                </SelectItem>
              ))}
            </SelectGroup>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
};

export const AiTab = () => {
  const db = useEvolu();
  const settings = useSettings();
  const credentials = useCredentials();
  useOpenRouterSignIn({
    onKey: (secret) => connectOpenRouter(db, secret),
    onError: reportSignInFailure,
  });

  const { providerId, modelId, answerLanguage } = settings;
  const setup = resolveAiSetup(settings, credentials);
  const credential = credentials.find(({ provider }) => provider === providerId) ?? null;
  const capabilities =
    settings.modelCapabilities ?? (providerId && defaultCapabilities(providerId, modelId));

  return (
    <div className="grid min-w-0 gap-4">
      <SettingsBlock
        title="DI tiekėjas"
        info="Raktai yra tik jūsų įrenginiuose, o tarp jų keliauja užšifruoti. Naršyklė kreipiasi tiesiai į DI tiekėją, tad šios programėlės serveris raktų negauna. Jie nepatenka į eksportus ir atsargines kopijas."
      >
        <ProviderSelect
          provider={providerId}
          connected={new Set(credentials.map(({ provider }) => provider))}
        />
        {providerId !== null && (
          <KeyPanel key={providerId} provider={providerId} credential={credential} />
        )}
      </SettingsBlock>
      {providerId !== null && credential !== null && (
        <SettingsBlock title="Modelis">
          <ModelPicker
            credential={{
              provider: providerId,
              secret: credential.secret ?? "",
              baseUrl: credential.baseUrl,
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
