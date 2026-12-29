import { EyeIcon, EyeOffIcon, LogInIcon, Trash2Icon } from "lucide-react";
import { useState } from "react";
import { CopyIconButton } from "@/components/copy-button";
import { IconButton } from "@/components/icon-button";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useAppOwners, useEvolu, useEvoluApp } from "@/db/evolu";
import { confirm } from "@/lib/confirm";
import { formatDateTime } from "@/lib/format";
import { notifyError } from "@/lib/notify";
import { clearLog } from "@/features/debug-log/store";

const VISIBLE_ID_CHARS = 8;

export const MnemonicPanel = () => {
  const { appOwner } = useEvolu();
  const [isVisible, setIsVisible] = useState(false);
  const show = async (): Promise<void> => {
    const isConfirmed = await confirm({
      title: "Rodyti atkūrimo frazę?",
      description:
        "Kas žino šią frazę, mato visus jūsų duomenis ir DI raktus. Įsitikinkite, kad niekas nežiūri į ekraną.",
      actionLabel: "Rodyti",
    });
    if (isConfirmed) setIsVisible(true);
  };
  if (!isVisible) {
    return (
      <Button variant="outline" className="justify-self-start" onClick={show}>
        <EyeIcon />
        Rodyti frazę
      </Button>
    );
  }
  return (
    <div className="grid gap-2">
      <div className="flex items-start gap-1 rounded-md bg-muted p-1 pl-3">
        <p className="min-w-0 flex-1 py-2 font-mono text-sm leading-relaxed" data-testid="mnemonic">
          {appOwner.mnemonic}
        </p>
        <CopyIconButton text={appOwner.mnemonic ?? ""} label="Kopijuoti frazę" />
      </div>
      <Button variant="ghost" className="justify-self-start" onClick={() => setIsVisible(false)}>
        <EyeOffIcon />
        Slėpti
      </Button>
    </div>
  );
};

/** Lists the other accounts stored on this device. */
export const AccountList = () => {
  const app = useEvoluApp();
  const owners = useAppOwners();
  const { appOwner } = useEvolu();
  if (owners.length < 2) return null;

  const remove = async (id: (typeof owners)[number]["id"]): Promise<void> => {
    const isConfirmed = await confirm({
      title: "Pašalinti paskyrą iš šio įrenginio?",
      description:
        "Nesinchronizuoti pakeitimai dings. Be atkūrimo frazės arba kito įrenginio paskyros nebeatversite.",
      actionLabel: "Pašalinti",
      isDestructive: true,
    });
    if (!isConfirmed) return;
    const removed = await app.remove(id);
    if (removed.ok) await clearLog(id).catch(() => notifyError("Nepavyko išvalyti DI žurnalo."));
    if (!removed.ok)
      notifyError("Paskyros pašalinti nepavyko", {
        description: removed.error.type,
      });
  };

  return (
    <ul className="divide-y rounded-md border">
      {owners.map(({ id, lastOpenedAt }) => {
        const isCurrent = id === appOwner.id;
        return (
          <li key={id} className="flex min-h-12 items-center gap-1 pl-3 text-sm">
            <div className="min-w-0 flex-1">
              <code className="font-mono">{id.slice(0, VISIBLE_ID_CHARS)}</code>
              {lastOpenedAt && (
                <span className="ml-2 text-muted-foreground">{formatDateTime(lastOpenedAt)}</span>
              )}
            </div>
            {isCurrent ? (
              <Badge className="mr-3">Atverta</Badge>
            ) : (
              <>
                <Button variant="ghost" onClick={() => app.open(id)}>
                  <LogInIcon />
                  Atverti
                </Button>
                <IconButton
                  label="Pašalinti paskyrą"
                  icon={<Trash2Icon />}
                  onClick={() => remove(id)}
                />
              </>
            )}
          </li>
        );
      })}
    </ul>
  );
};
