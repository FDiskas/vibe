import { useMutation } from "@tanstack/react-query";
import { DownloadIcon, UploadIcon } from "lucide-react";
import { useRef, useState } from "react";
import { ActionButton } from "@/components/action-button";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useEvolu } from "@/db/evolu";
import { downloadBlob } from "@/lib/download";
import { formatDateTime, formatNumber } from "@/lib/format";
import { notifyError, notifySuccess } from "@/lib/notify";
import { backupTableLabel, parseBackup, type Backup, type ImportPreview } from "./backup";
import { exportBackup, importBackup, loadImportPreview } from "./backup-store";

const ISO_DATE_LENGTH = 10;

interface PendingImport {
  readonly backup: Backup;
  readonly preview: ReadonlyArray<ImportPreview>;
}

const ImportPreviewDialog = ({
  pending,
  onClose,
}: {
  pending: PendingImport;
  onClose: () => void;
}) => {
  const db = useEvolu();
  const { backup, preview } = pending;
  const importable = preview.reduce((sum, { added, replaced }) => sum + added + replaced, 0);
  return (
    <Dialog open onOpenChange={(isOpen) => !isOpen && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Atkurti iš kopijos?</DialogTitle>
          <DialogDescription>
            Kopija sukurta {formatDateTime(backup.exportedAt)}. Tie patys įrašai bus pakeisti
            kopijos turiniu, kiti liks.
          </DialogDescription>
        </DialogHeader>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Duomenys</TableHead>
              <TableHead className="text-right">Nauji</TableHead>
              <TableHead className="text-right">Pakeisti</TableHead>
              <TableHead className="text-right">Netinka</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody className="tabular-nums">
            {preview.map(({ table, added, replaced, invalid }) => (
              <TableRow key={table}>
                <TableCell>{backupTableLabel(table)}</TableCell>
                <TableCell className="text-right">{formatNumber(added)}</TableCell>
                <TableCell className="text-right">{formatNumber(replaced)}</TableCell>
                <TableCell className="text-right">{formatNumber(invalid)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        <DialogFooter className="items-center">
          <ActionButton
            disabledReason={importable === 0 ? "Kopijoje nėra tinkamų įrašų" : null}
            onClick={() => {
              notifySuccess(`Atkurta įrašų: ${formatNumber(importBackup(db, backup))}`);
              onClose();
            }}
          >
            <UploadIcon />
            Atkurti
          </ActionButton>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export const BackupPanel = () => {
  const db = useEvolu();
  const fileInput = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<PendingImport | null>(null);
  const save = useMutation({
    networkMode: "always",
    mutationFn: async () => {
      const backup = await exportBackup(db);
      downloadBlob(
        new Blob([JSON.stringify(backup)], { type: "application/json" }),
        `vibe-idejos-${backup.exportedAt.slice(0, ISO_DATE_LENGTH)}.json`,
      );
    },
    onError: (error) => notifyError("Kopijos sukurti nepavyko", { description: error.message }),
  });

  const openFile = async (file: File): Promise<void> => {
    const backup = parseBackup(await file.text());
    if (!backup) {
      notifyError("Tai ne „Vibe idėjų“ atsarginė kopija");
      return;
    }
    setPending({ backup, preview: await loadImportPreview(db, backup) });
  };

  return (
    <div className="flex flex-wrap gap-2">
      <ActionButton
        variant="outline"
        disabledReason={save.isPending ? "Ruošiama kopija" : null}
        onClick={() => save.mutate()}
      >
        <DownloadIcon />
        Atsisiųsti kopiją
      </ActionButton>
      <Button variant="outline" onClick={() => fileInput.current?.click()}>
        <UploadIcon />
        Atkurti iš kopijos
      </Button>
      <input
        ref={fileInput}
        type="file"
        accept="application/json,.json"
        hidden
        aria-hidden
        tabIndex={-1}
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) void openFile(file);
          event.target.value = "";
        }}
      />
      {pending && <ImportPreviewDialog pending={pending} onClose={() => setPending(null)} />}
    </div>
  );
};
