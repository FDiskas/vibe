import { CircleAlertIcon, CircleCheckIcon } from "lucide-react";
import { Link } from "@/app/link";
import { Button } from "@/components/ui/button";
import { unfoldAdvanced } from "@/features/settings/settings-link";
import { describeActivity, describeBriefly, describeShare, percentOf } from "./describe-download";
import { useDownloads, useShownCards, type Download, type DownloadPhase } from "./download-store";
import { modelCardPath } from "./model-card-link";

const RING_RADIUS = 8;
const RING_LENGTH = 2 * Math.PI * RING_RADIUS;

const ProgressRing = ({ percent }: { readonly percent: number }) => (
  <svg viewBox="0 0 20 20" className="size-5! -rotate-90" fill="none" strokeWidth={3} aria-hidden>
    <circle cx={10} cy={10} r={RING_RADIUS} className="stroke-input" />
    <circle
      cx={10}
      cy={10}
      r={RING_RADIUS}
      className="stroke-primary"
      strokeDasharray={RING_LENGTH}
      strokeDashoffset={RING_LENGTH * (1 - percent / 100)}
    />
  </svg>
);

const PhaseMark = ({ download }: { readonly download: Download }) => {
  if (download.phase === "finished")
    return <CircleCheckIcon className="size-5 text-primary" aria-hidden />;
  if (download.phase === "stopped")
    return <CircleAlertIcon className="size-5 text-destructive" aria-hidden />;
  return <ProgressRing percent={percentOf(download)} />;
};

/** What matters most now goes first: one chip speaks for all downloads. */
const PHASE_ORDER: ReadonlyArray<DownloadPhase> = [
  "downloading",
  "reconnecting",
  "offline",
  "checking",
  "stopped",
  "finished",
  "queued",
];

const pickDownload = (downloads: ReadonlyMap<string, Download>): Download | undefined =>
  [...downloads.values()].toSorted(
    (a, b) => PHASE_ORDER.indexOf(a.phase) - PHASE_ORDER.indexOf(b.phase),
  )[0];

/**
 * The download while its card is not on the screen. In a wide header it takes free space, and on
 * a small screen it lies over the corner, so nothing moves when it comes or goes.
 */
export const DownloadChip = () => {
  const download = pickDownload(useDownloads());
  const shownCards = useShownCards();
  if (!download || shownCards.has(download.model.id)) return null;
  const { id, name } = download.model;
  return (
    <Button
      variant="outline"
      className="w-60 justify-start gap-2 px-3 max-lg:fixed max-lg:right-4 max-lg:bottom-[calc(1rem+env(safe-area-inset-bottom)+var(--notice-space))] max-lg:z-40 max-lg:shadow-md max-lg:dark:bg-background"
      asChild
    >
      <Link
        href={modelCardPath(id)}
        onClick={unfoldAdvanced}
        data-download-chip={download.phase}
        aria-label={`Modelis „${name}“: ${describeShare(download)}. ${describeActivity(download)}. Atverti nustatymuose`}
      >
        <PhaseMark download={download} />
        <span className="-ml-1 min-w-0 flex-1 truncate pl-1">{name}</span>
        <span className="text-xs text-muted-foreground tabular-nums">
          {describeBriefly(download)}
        </span>
      </Link>
    </Button>
  );
};
