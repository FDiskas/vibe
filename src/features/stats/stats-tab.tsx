import { SpendStats } from "@/features/costs/spend-stats";
import { DebugLog } from "@/features/debug-log/debug-log";
import { useQuery } from "@tanstack/react-query";
import {
  EyeIcon,
  EyeOffIcon,
  HardDriveIcon,
  PaperclipIcon,
  SparklesIcon,
  Trash2Icon,
  TriangleAlertIcon,
} from "lucide-react";
import { useState, type ReactNode } from "react";
import { usePublicConfig } from "@/app/public-config";
import { CopyIconButton } from "@/components/copy-button";
import { EmptyState } from "@/components/empty-state";
import { IconButton } from "@/components/icon-button";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useEvolu } from "@/db/evolu";
import { useAllRows } from "@/db/queries";
import { useRemoveAttachment } from "@/features/attachments/use-attachments";
import { JOB_KIND_LABELS } from "@/features/jobs/job-view";
import { SettingsBlock, SettingsGrid } from "@/features/settings/settings-block";
import {
  formatBytes,
  formatDateTime,
  formatElapsed,
  formatNumber,
  formatPercent,
} from "@/lib/format";
import {
  bytesPerIdea,
  jobStatsByKind,
  largestFiles,
  maskAccountId,
  otherBytes,
  sumUniqueBytes,
  toQuotaUsage,
} from "./storage-stats";
import { SYNC_LABELS, useLastSyncedAt, useSyncType } from "./use-sync-info";

const LARGEST_FILES = 5;
const REFRESH_MS = 10_000;

const Fact = ({ label, children }: { readonly label: string; readonly children: ReactNode }) => (
  <div className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-sm">
    <dt className="text-muted-foreground">{label}</dt>
    <dd className="min-w-0 font-medium break-all tabular-nums">{children}</dd>
  </div>
);

const StorageBlock = () => {
  const db = useEvolu();
  const { data } = useQuery({
    queryKey: ["storage-usage", db.appOwner.id],
    networkMode: "always",
    refetchInterval: REFRESH_MS,
    queryFn: async () => {
      const [estimate, database, persistence] = await Promise.all([
        navigator.storage.estimate(),
        db.exportDatabase(),
        db.devicePersistence,
      ]);
      return {
        usage: toQuotaUsage(estimate),
        databaseBytes: database.byteLength,
        persistence,
      };
    },
  });
  return (
    <SettingsBlock
      title="Vieta naršyklėje"
      info="Ištrinti įrašai ir priedai dingsta iš programos, bet jų istorija dar užima vietą duomenų bazėje."
    >
      {data ? (
        <>
          <Progress value={data.usage.ratio * 100} aria-label="Panaudota vietos" />
          <dl className="grid gap-2">
            <Fact label="Panaudota">
              {formatBytes(data.usage.usedBytes)} iš {formatBytes(data.usage.quotaBytes)} (
              {formatPercent(data.usage.ratio)})
            </Fact>
            <Fact label="Iš to duomenų bazė">{formatBytes(data.databaseBytes)}</Fact>
            <Fact label="Iš to programos failai ir kita">
              {formatBytes(otherBytes(data.usage.usedBytes, data.databaseBytes))}
            </Fact>
          </dl>
          <p className="text-sm text-muted-foreground">
            „Panaudota“ – viskas, ką programa laiko šioje naršyklėje: duomenų bazė ir programos
            failai, kad ji veiktų be interneto. Duomenų bazėje yra tik jūsų įrašai, priedai ir jų
            pakeitimų istorija. Naršyklė dydžius pateikia apytikriai.
          </p>
          {data.usage.isNearLimit && (
            <Alert className="bg-warning text-warning-foreground">
              <TriangleAlertIcon />
              <AlertTitle>Vietos lieka mažai</AlertTitle>
              <AlertDescription className="text-warning-foreground">
                Atsisiųskite kopiją ir pašalinkite didžiausius priedus.
              </AlertDescription>
            </Alert>
          )}
          {data.persistence === "NotPersisted" && (
            <Alert>
              <HardDriveIcon />
              <AlertTitle>Naršyklė gali ištrinti duomenis</AlertTitle>
              <AlertDescription>
                Įdiekite programą arba įjunkite sinchronizavimą, kad idėjos nedingtų trūkstant
                vietos.
              </AlertDescription>
            </Alert>
          )}
        </>
      ) : (
        <Skeleton className="h-20 w-full" />
      )}
    </SettingsBlock>
  );
};

/** The full id shows only when the user asks for it. */
const AccountId = ({ id }: { readonly id: string }) => {
  const [isVisible, setIsVisible] = useState(false);
  return (
    <span className="flex items-center">
      <code className="min-w-0 font-mono">{isVisible ? id : maskAccountId(id)}</code>
      <IconButton
        label={isVisible ? "Slėpti paskyros ID" : "Rodyti visą paskyros ID"}
        icon={isVisible ? <EyeOffIcon /> : <EyeIcon />}
        onClick={() => setIsVisible(!isVisible)}
      />
      <CopyIconButton text={id} label="Kopijuoti paskyros ID" />
    </span>
  );
};

const SyncBlock = () => {
  const { appOwner } = useEvolu();
  const { relayUrl } = usePublicConfig();
  const sync = useSyncType();
  const lastSyncedAt = useLastSyncedAt();
  return (
    <SettingsBlock title="Sinchronizavimas">
      <dl className="grid gap-2">
        <Fact label="Būsena">{SYNC_LABELS[sync]}</Fact>
        <Fact label="Serveris">{relayUrl ?? "Nenustatytas"}</Fact>
        <Fact label="Paskutinį kartą">
          {lastSyncedAt ? formatDateTime(lastSyncedAt) : "Dar nebuvo"}
        </Fact>
        <Fact label="Paskyros ID">
          <AccountId key={appOwner.id} id={appOwner.id} />
        </Fact>
      </dl>
    </SettingsBlock>
  );
};

const CountsBlock = () => {
  const counts = {
    Idėjos: useAllRows("idea").length,
    Klausimai: useAllRows("question").length,
    Komentarai: useAllRows("comment").length + useAllRows("ideaComment").length,
    "Žodyno terminai": useAllRows("glossaryTerm").length,
    "Tikrinimo punktai": useAllRows("verificationItem").length,
    "Fono darbų įrašai": useAllRows("jobLog").length,
  };
  return (
    <SettingsBlock title="Įrašai">
      <dl className="grid gap-2">
        {Object.entries(counts).map(([label, count]) => (
          <Fact key={label} label={label}>
            {formatNumber(count)}
          </Fact>
        ))}
      </dl>
    </SettingsBlock>
  );
};

const AttachmentsBlock = () => {
  const attachments = useAllRows("attachment");
  const ideas = useAllRows("idea");
  const removeFile = useRemoveAttachment();
  const originals = attachments.filter(({ ownerKind }) => ownerKind !== "thumbnail");
  if (originals.length === 0) {
    return (
      <SettingsBlock title="Priedai">
        <EmptyState icon={PaperclipIcon} title="Priedų nėra" />
      </SettingsBlock>
    );
  }
  return (
    <SettingsBlock
      title="Priedai"
      info="Vienodi failai saugomi ir skaičiuojami vieną kartą. Miniatiūros įskaičiuotos."
    >
      <dl className="grid gap-2">
        <Fact label="Iš viso">
          {formatNumber(originals.length)} · {formatBytes(sumUniqueBytes(attachments))}
        </Fact>
      </dl>
      <div>
        <h3 className="text-sm font-medium">Pagal idėją</h3>
        <dl className="mt-2 grid gap-2">
          {bytesPerIdea(attachments, ideas).map(({ ideaId, title, bytes }) => (
            <Fact key={ideaId} label={title}>
              {formatBytes(bytes)}
            </Fact>
          ))}
        </dl>
      </div>
      <div>
        <h3 className="text-sm font-medium">Didžiausi</h3>
        <ul className="divide-y">
          {largestFiles(attachments, LARGEST_FILES).map((attachment) => (
            <li key={attachment.id} className="flex items-center gap-2 text-sm">
              <span className="-ml-1 min-w-0 flex-1 truncate pl-1">{attachment.fileName}</span>
              <span className="text-muted-foreground tabular-nums">
                {formatBytes(attachment.byteSize)}
              </span>
              <IconButton
                label={`Pašalinti „${attachment.fileName}“`}
                icon={<Trash2Icon />}
                onClick={() => removeFile(attachment)}
              />
            </li>
          ))}
        </ul>
      </div>
    </SettingsBlock>
  );
};

const AiUsageBlock = () => {
  const stats = jobStatsByKind(useAllRows("jobLog"));
  return (
    <SettingsBlock title="DI darbai" className="lg:col-span-2">
      {stats.length === 0 ? (
        <EmptyState icon={SparklesIcon} title="DI darbų dar nebuvo" />
      ) : (
        <Table className="max-sm:[&_thead]:hidden max-sm:[&_tr]:grid max-sm:[&_tr]:grid-cols-2 max-sm:[&_td]:text-left max-sm:[&_td]:whitespace-normal max-sm:[&_td:first-child]:col-span-2 max-sm:[&_td:first-child]:font-medium">
          <TableHeader>
            <TableRow>
              <TableHead>Darbas</TableHead>
              <TableHead className="text-right">Kartai</TableHead>
              <TableHead className="text-right">Nepavyko</TableHead>
              <TableHead className="text-right">Vid. trukmė</TableHead>
              <TableHead className="text-right">Simboliai</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody className="tabular-nums">
            {stats.map(({ kind, runs, failures, averageDurationMs, contextChars }) => (
              <TableRow key={kind}>
                <TableCell>{JOB_KIND_LABELS[kind].name}</TableCell>
                <TableCell className="text-right">
                  <span className="sm:hidden">Kartai · </span>
                  {formatNumber(runs)}
                </TableCell>
                <TableCell className="text-right">
                  <span className="sm:hidden">Nepavyko · </span>
                  {formatNumber(failures)}
                </TableCell>
                <TableCell className="text-right">
                  <span className="sm:hidden">Vid. · </span>
                  {averageDurationMs === null ? "–" : formatElapsed(averageDurationMs)}
                </TableCell>
                <TableCell className="text-right">
                  <span className="sm:hidden">Simb. · </span>
                  {formatNumber(contextChars)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </SettingsBlock>
  );
};

export const StatsTab = () => (
  <SettingsGrid>
    <DebugLog />
    <SpendStats />
    <StorageBlock />
    <SyncBlock />
    <CountsBlock />
    <AttachmentsBlock />
    <AiUsageBlock />
  </SettingsGrid>
);
