import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { describeActivity, describeAmount, describeShare, percentOf } from "./describe-download";
import type { Download } from "./download-store";

/** The ink of some letters starts left of their box, and the ellipsis must not cut it. */
const ONE_LINE = "-mx-1 truncate px-1";

interface DownloadProgressProps {
  readonly download: Download;
  readonly onCancel: () => void;
}

/** The one place with the full progress of a download. Its height is the same in each phase. */
export const DownloadProgress = ({ download, onCancel }: DownloadProgressProps) => {
  const { name } = download.model;
  const share = describeShare(download);
  const amount = describeAmount(download);
  const activity = describeActivity(download);
  return (
    <div className="flex max-w-md min-w-0 items-center gap-3" data-download-progress>
      <div className="grid min-w-0 flex-1 gap-1 tabular-nums">
        <Progress
          aria-label={`Modelio „${name}“ atsisiuntimas`}
          value={percentOf(download)}
          getValueLabel={() => `${share}, ${amount}. ${activity}`}
          className="h-1.5"
        />
        <span className={`${ONE_LINE} text-sm leading-5`}>
          {share} · {amount}
        </span>
        <span className={`${ONE_LINE} text-xs leading-4 text-muted-foreground`} title={activity}>
          {activity}
        </span>
      </div>
      <Button
        type="button"
        variant="outline"
        aria-label={`Atšaukti „${name}“ atsisiuntimą`}
        onClick={onCancel}
      >
        Atšaukti
      </Button>
    </div>
  );
};
