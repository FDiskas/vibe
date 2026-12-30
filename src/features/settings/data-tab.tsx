import { ArchiveRestoreIcon, Trash2Icon } from "lucide-react";
import { UnlinkedMarkdown } from "@/components/markdown/inline-markdown";
import { Button } from "@/components/ui/button";
import { useEvolu, useEvoluApp } from "@/db/evolu";
import { useDeletedIdeas } from "@/db/queries";
import { BackupPanel } from "@/features/backup/backup-panel";
import { setIdeaDeleted } from "@/features/board/idea-store";
import { AccountList, MnemonicPanel } from "@/features/pairing/account-panel";
import { JoinForm } from "@/features/pairing/join-form";
import { PairingPanel } from "@/features/pairing/pairing-panel";
import { confirm } from "@/lib/confirm";
import { notifyError, notifySuccess } from "@/lib/notify";
import { deleteAllLocalData } from "./delete-all";
import { SettingsBlock, SettingsColumn, SettingsGrid } from "./settings-block";

const DELETE_WORD = "IŠTRINTI";

const TrashList = () => {
  const db = useEvolu();
  const ideas = useDeletedIdeas();
  if (ideas.length === 0) {
    return <p className="text-sm text-muted-foreground">Šiukšlinė tuščia</p>;
  }
  return (
    <ul className="divide-y">
      {ideas.map(({ id, title }) => (
        <li key={id} className="flex items-center gap-2 text-sm">
          <UnlinkedMarkdown markdown={title} className="-ml-1 min-w-0 flex-1 truncate pl-1" />
          <Button
            variant="ghost"
            onClick={() => {
              setIdeaDeleted(db, id, false);
              notifySuccess("Idėja grąžinta į lentą");
            }}
          >
            <ArchiveRestoreIcon />
            Grąžinti
          </Button>
        </li>
      ))}
    </ul>
  );
};

const DeleteAllButton = () => {
  const app = useEvoluApp();
  const remove = async (): Promise<void> => {
    const isConfirmed = await confirm({
      title: "Ištrinti viską iš šio įrenginio?",
      description:
        "Dings visos paskyros, idėjos ir raktai šioje naršyklėje. Be atkūrimo frazės arba kopijos jų nebeatgausite. Sinchronizavimo serveryje užšifruoti duomenys lieka.",
      actionLabel: "Ištrinti viską",
      isDestructive: true,
      requiredText: DELETE_WORD,
    });
    if (!isConfirmed) return;
    try {
      await deleteAllLocalData(app);
    } catch (error) {
      notifyError(
        "Ištrinti nepavyko. Uždarykite kitas šios programos korteles ir bandykite dar kartą.",
        {
          description: error instanceof Error ? error.message : String(error),
        },
      );
    }
  };
  return (
    <Button variant="destructive" className="justify-self-start" onClick={remove}>
      <Trash2Icon />
      Ištrinti viską
    </Button>
  );
};

export const DataTab = () => (
  <SettingsGrid>
    <SettingsColumn>
      <SettingsBlock
        title="Prijungti telefoną ar kitą naršyklę"
        info="QR kode yra tik vienkartinis raktas. Serveris dvi minutes laiko užšifruotus duomenis, kurių pats perskaityti negali."
      >
        <PairingPanel />
      </SettingsBlock>
      <SettingsBlock
        title="Atkūrimo frazė"
        info="Tai vienintelis būdas atgauti duomenis, kai neturite kito prijungto įrenginio. Laikykite ją slaptažodžių tvarkyklėje."
      >
        <MnemonicPanel />
      </SettingsBlock>
      <SettingsBlock
        title="Atverti turimą paskyrą"
        info="Šio įrenginio dabartinė paskyra neišnyks – ji liks sąraše."
      >
        <JoinForm />
        <AccountList />
      </SettingsBlock>
    </SettingsColumn>
    <SettingsColumn>
      <SettingsBlock
        title="Atsarginė kopija"
        info="Kopijoje yra visos idėjos ir priedai. DI raktų joje nėra. Ji nešifruota, tad saugokite failą."
      >
        <BackupPanel />
      </SettingsBlock>
      <SettingsBlock title="Šiukšlinė">
        <TrashList />
      </SettingsBlock>
      <SettingsBlock title="Šio įrenginio duomenys">
        <DeleteAllButton />
      </SettingsBlock>
    </SettingsColumn>
  </SettingsGrid>
);
