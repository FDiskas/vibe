import { BudgetInput } from "@/features/costs/budget-input";
import { DownloadedModels } from "@/features/local/downloaded-models";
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
import { useEvolu, type Db } from "@/db/evolu";
import { listProviderModels } from "@/features/ai/ask-provider";
import { describeError } from "@/lib/api";
import { defaultCapabilities, PROVIDER_IDS, PROVIDERS, type ProviderId } from "@/shared/providers";
import { notifyError, notifySuccess } from "@/lib/notify";
import { AdvancedSettings } from "./advanced-settings";
import { ThemeSettings } from "./appearance-settings";
import { ConnectionTest } from "./connection-test";
import { KeyPanel } from "./key-panel";
import { ModelPicker } from "./model-picker";
import { useOpenRouterSignIn } from "./open-router-sign-in";
import {
  resolveAiSetup,
  saveCredential,
  saveSettings,
  useCredentials,
  useSettings,
} from "./setting-store";
import { SettingsBlock, SettingsColumn, SettingsGrid } from "./settings-block";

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
  notifySuccess("Prisijungta per OpenRouter");
  learnCapabilities(db, secret).catch((error: unknown) =>
    notifyError("Nepavyko gauti modelio galimybių.", {
      description: describeError(error).message,
    }),
  );
};

const reportSignInFailure = (error: unknown): void => {
  notifyError("Prisijungti nepavyko. Bandykite dar kartą.", {
    description: describeError(error).message,
  });
};

const PROVIDER_GROUPS = [
  { signIn: "openrouter", label: "Prisijungus arba su API raktu" },
  { signIn: "key", label: "Tik su API raktu" },
] as const;

const ProviderSelect = ({ provider }: { readonly provider: ProviderId | null }) => {
  const db = useEvolu();
  return (
    <div className="grid gap-2">
      <Label htmlFor="provider">Tiekėjas</Label>
      <Select value={provider ?? ""} onValueChange={(id) => selectModel(db, id as ProviderId)}>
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

  const { providerId, modelId } = settings;
  const setup = resolveAiSetup(settings, credentials);
  const credential = credentials.find(({ provider }) => provider === providerId) ?? null;

  return (
    <>
      <SettingsGrid>
        <SettingsColumn>
          <SettingsBlock
            title="DI tiekėjas"
            info="Raktai yra tik jūsų įrenginiuose, o tarp jų keliauja užšifruoti. Naršyklė kreipiasi tiesiai į DI tiekėją, tad šios programėlės serveris raktų negauna. Jie nepatenka į eksportus ir atsargines kopijas."
          >
            <ProviderSelect provider={providerId} />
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
              {setup ? (
                <ConnectionTest key={`${providerId}:${modelId}`} setup={setup} />
              ) : (
                <p className="text-sm text-muted-foreground">
                  Pasirinkite modelį, kad DI pradėtų veikti.
                </p>
              )}
            </SettingsBlock>
          )}
        </SettingsColumn>
        <SettingsColumn>
          <SettingsBlock title="Biudžetas">
            <BudgetInput />
          </SettingsBlock>
          <ThemeSettings />
          <DownloadedModels />
        </SettingsColumn>
      </SettingsGrid>
      <AdvancedSettings />
    </>
  );
};
