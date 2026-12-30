import type { Settings } from "@/features/settings/setting-store";
import type { Route } from "@/features/routing/route";
import { withLocalModelLock } from "@/features/local/runtime";
import { abortWhenHidden, waitUntilConvenient } from "./job-conditions";
import { JobPausedError } from "./job-errors";
import type { WaitReason } from "./job-note";

interface TurnOptions {
  readonly route: Route;
  readonly rules: Pick<Settings, "batteryThreshold" | "pausesWhenHidden">;
  readonly signal: AbortSignal;
  /** Called each time the job goes back to the queue. */
  readonly onWait: (reason: WaitReason | null) => void;
}

type Work<Result> = (signal: AbortSignal) => Promise<Result>;

const runInTurn = <Result>({ route, signal }: TurnOptions, work: Work<Result>): Promise<Result> =>
  route.tier === "local" ? withLocalModelLock(signal, () => work(signal)) : work(signal);

/**
 * Local jobs run one at a time. An automatic one follows the rules of the user: the power of a
 * phone, and a hidden tab. Work at a provider costs the device nothing, so it always goes on.
 */
export const takeTurn = async <Result>(
  options: TurnOptions,
  work: Work<Result>,
): Promise<Result> => {
  const { route, rules, signal, onWait } = options;
  if (!route.automatic || route.tier !== "local") return runInTurn(options, work);
  for (;;) {
    await waitUntilConvenient({ rules, signal, onWait });
    try {
      return await runInTurn(options, async () => {
        if (!rules.pausesWhenHidden) return work(signal);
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
