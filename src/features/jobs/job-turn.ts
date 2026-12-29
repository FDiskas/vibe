import type { Settings } from "@/features/settings/setting-store";
import type { Route } from "@/features/routing/route";
import { abortWhenHidden, waitUntilConvenient } from "./job-conditions";
import { JobPausedError } from "./job-errors";
import type { WaitReason } from "./job-note";

/** One local model fills the memory of the graphics card, so tabs share one turn. */
const LOCAL_MODEL_LOCK = "vibe-local-model";

interface TurnOptions {
  readonly route: Route;
  readonly batteryThreshold: Settings["batteryThreshold"];
  readonly signal: AbortSignal;
  /** Called each time the job goes back to the queue. */
  readonly onWait: (reason: WaitReason | null) => void;
}

type Work<Result> = (signal: AbortSignal) => Promise<Result>;

const runInTurn = <Result>({ route, signal }: TurnOptions, work: Work<Result>): Promise<Result> =>
  route.tier === "local"
    ? navigator.locks.request(LOCAL_MODEL_LOCK, { signal }, () => work(signal))
    : work(signal);

/** Local jobs run one at a time. An automatic local job also stops while the tab is hidden. */
export const takeTurn = async <Result>(
  options: TurnOptions,
  work: Work<Result>,
): Promise<Result> => {
  const { route, batteryThreshold, signal, onWait } = options;
  if (!route.automatic) return runInTurn(options, work);
  for (;;) {
    await waitUntilConvenient({ batteryThreshold, signal, onWait });
    try {
      return await runInTurn(options, async () => {
        if (route.tier !== "local") return work(signal);
        const hidden = abortWhenHidden(new JobPausedError());
        try {
          hidden.signal.throwIfAborted();
          return await work(AbortSignal.any([signal, hidden.signal]));
        } finally {
          hidden.stop();
        }
      });
    } catch (error) {
      if (!(error instanceof JobPausedError)) throw error;
      onWait("hidden");
    }
  }
};
