import { FileInputIcon, FlagIcon } from "lucide-react";
import { CopyButton } from "@/components/copy-button";
import { Button } from "@/components/ui/button";
import { ImplementationForm } from "@/features/idea/implementation-form";
import { countOpenFindings, isVerificationComplete } from "@/features/verification/completion";
import { ImportDialog } from "@/features/verification/import-dialog";
import { buildCombinedFixPrompt, buildTestingPrompt } from "@/features/verification/prompts";
import { VerificationList } from "@/features/verification/verification-list";
import { StepFrame } from "../step-frame";
import { useWizard } from "../use-wizard";

const FORM_ID = "implementation-form";

/** From the first link to the last fixed finding. The app suggests the end, the user confirms it. */
export const BuildStep = () => {
  const { rows, actions, goToNext } = useWizard();
  const { idea, items, questions, glossary, attachments } = rows;
  const { implementationUrl: url } = idea;
  const openCount = countOpenFindings(items);
  const isComplete = isVerificationComplete(items);

  const finish = async (): Promise<void> => {
    goToNext();
    await actions.move(idea.id, { status: "done", beforeId: null });
  };
  const finishButton = idea.status !== "done" && (
    <Button variant={isComplete ? "default" : "ghost"} onClick={finish}>
      <FlagIcon />
      Užbaigti idėją
    </Button>
  );
  const importDialog = (isPrimary: boolean) => (
    <ImportDialog
      ideaId={idea.id}
      items={items}
      trigger={
        <Button variant={isPrimary ? "default" : "outline"}>
          <FileInputIcon />
          Įrašyti patikros rezultatą
        </Button>
      }
    />
  );

  const primary = () => {
    if (isComplete) return finishButton;
    if (openCount > 0)
      return (
        <CopyButton
          text={buildCombinedFixPrompt(items)}
          label={`Kopijuoti pataisymus (${openCount})`}
        />
      );
    if (url) return importDialog(true);
    return (
      <Button type="submit" form={FORM_ID}>
        Įrašyti nuorodą
      </Button>
    );
  };
  const title = () => {
    if (isComplete) return "Viskas patikrinta. Ar idėja baigta?";
    if (openCount > 0) return "Sutvarkykite rastas problemas";
    return url ? "Patikrinkite, kas sukurta" : "Kur galima pamatyti produktą?";
  };
  return (
    <StepFrame
      title={title()}
      kicker={
        url || items.length > 0
          ? null
          : "Kai produktas veiks, įrašykite jo adresą. Idėja bus pažymėta „Įgyvendinama“."
      }
      primary={primary()}
      secondary={!isComplete && finishButton}
    >
      <ImplementationForm idea={idea} formId={FORM_ID} />
      {url && (
        <section aria-label="Patikra" className="grid min-w-0 justify-items-start gap-2">
          <h4 className="text-base font-semibold">Patikra</h4>
          <p className="text-sm text-pretty text-muted-foreground">
            Duokite užklausą testuojančiam DI agentui. Jo atsakymą įrašysite čia.
          </p>
          <div className="flex flex-wrap gap-2">
            <CopyButton
              variant="outline"
              text={buildTestingPrompt({ idea, questions, glossary }, url)}
              label="Kopijuoti testavimo užklausą"
            />
            {items.length > 0 && importDialog(false)}
          </div>
        </section>
      )}
      {(url || items.length > 0) && (
        <VerificationList ideaId={idea.id} items={items} attachments={attachments} />
      )}
    </StepFrame>
  );
};
