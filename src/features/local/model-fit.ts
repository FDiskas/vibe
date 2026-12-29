import { formatBytes } from "@/lib/format";
import { isCurated, qualityRank } from "./curated-models";
import type { DeviceInfo } from "./device-info";
import type { LocalModel } from "./local-model";

export const FITS = ["recommended", "works", "risky", "unsupported"] as const;
export type Fit = (typeof FITS)[number];

export interface ModelFit {
  readonly fit: Fit;
  readonly badge: string;
  /** What makes the model risky or impossible here. */
  readonly reason: string | null;
}

export const FIT_GROUPS: Record<Fit, string> = {
  recommended: "Rekomenduojama tavo GPU",
  works: "Telpa",
  risky: "Rizikinga",
  unsupported: "Nepalaikoma",
};

const FIT_BADGES: Record<Fit, string> = {
  recommended: "Rekomenduojama šiam įrenginiui",
  works: "Turėtų veikti",
  risky: "Rizikinga: gali neužtekti atminties",
  unsupported: "Nepalaikoma",
};
const NO_WEBGPU_BADGE = "Nepalaikoma: nėra WebGPU";

const GB = 1e9;

/**
 * The memory that a model may need before it is a risk. WebGPU does not tell the memory of the
 * graphics card, so these steps only rank devices. Never show them as the size of a card.
 */
const TOP_BUDGET = 9 * GB;
const USUAL_BUDGET = 6.5 * GB;
const SHARED_BUDGET = 4.5 * GB;
const MIDDLE_BUDGET = 3.1 * GB;
const LOW_BUDGET = 2.1 * GB;

/** Chrome reports at most 2 GiB, also for a card with much more memory. */
const TOP_BUFFER_BYTES = 2 * GB;
const MIDDLE_BUFFER_BYTES = 1 * GB;
const STRONG_MEMORY_GB = 16;
const WEAK_MEMORY_GB = 4;
const WEAK_CORES = 4;

/** A verified model may go this far over the budget and still count as one that should work. */
const VERIFIED_MARGIN = 1.4;
const LARGE_PHONE_DOWNLOAD_BYTES = 2 * GB;

type Hardware = Pick<
  DeviceInfo,
  "vendor" | "architecture" | "maxBufferBytes" | "memoryGb" | "cores" | "isPhone"
>;

/** An integrated graphics card shares the slower memory of the computer. */
const isIntegrated = ({ vendor, architecture }: Hardware): boolean =>
  vendor === "intel" && !/hpg/.test(architecture ?? "");

export const memoryBudget = (device: Hardware): number => {
  const { maxBufferBytes, memoryGb, cores } = device;
  const buffer = maxBufferBytes ?? 0;
  const isWeak = (memoryGb ?? Infinity) <= WEAK_MEMORY_GB || (cores ?? Infinity) <= WEAK_CORES;
  if (isWeak || buffer < MIDDLE_BUFFER_BYTES) return LOW_BUDGET;
  if (device.isPhone || buffer < TOP_BUFFER_BYTES) return MIDDLE_BUDGET;
  if (isIntegrated(device)) return SHARED_BUDGET;
  return (memoryGb ?? 0) >= STRONG_MEMORY_GB ? TOP_BUDGET : USUAL_BUDGET;
};

const describeNeeds = ({ downloadBytes, memoryBytes }: LocalModel): string =>
  `atsisiuntimas ${formatBytes(downloadBytes)}, atminties reikia apie ${formatBytes(memoryBytes)} (įvertis)`;

const describeRisk = (model: LocalModel, { isPhone }: Hardware): string =>
  isPhone
    ? `Telefonui tai didelis modelis: ${describeNeeds(model)}, greičiau seks baterija.`
    : `Pagal naršyklės ribas gali neužtekti atminties: ${describeNeeds(model)}.`;

/** Only what no setting can change makes a model impossible. Everything else is an advice. */
const findBlocker = (
  { largestBufferBytes }: LocalModel,
  { blocker, maxBufferBytes }: DeviceInfo,
): string | null => {
  if (blocker) return `Priežastis: ${blocker}.`;
  if (largestBufferBytes === null || maxBufferBytes === null) return null;
  return largestBufferBytes > maxBufferBytes
    ? `Modeliui reikia vientiso ${formatBytes(largestBufferBytes)} buferio, o naršyklė leidžia iki ${formatBytes(maxBufferBytes)}.`
    : null;
};

const judge = (model: LocalModel, device: DeviceInfo): Omit<ModelFit, "badge"> => {
  const blocker = findBlocker(model, device);
  if (blocker) return { fit: "unsupported", reason: blocker };
  const budget = memoryBudget(device);
  const isVerified = isCurated(model.id);
  const limit = isVerified ? budget * VERIFIED_MARGIN : budget;
  const isLargeForPhone = device.isPhone && model.downloadBytes > LARGE_PHONE_DOWNLOAD_BYTES;
  if (isLargeForPhone || model.memoryBytes > limit)
    return { fit: "risky", reason: describeRisk(model, device) };
  const isRecommended = isVerified && model.memoryBytes <= budget;
  return { fit: isRecommended ? "recommended" : "works", reason: null };
};

export const fitOf = (model: LocalModel, device: DeviceInfo): ModelFit => {
  const { fit, reason } = judge(model, device);
  return { fit, reason, badge: device.blocker ? NO_WEBGPU_BADGE : FIT_BADGES[fit] };
};

export interface FitGroup {
  readonly fit: Fit;
  readonly models: ReadonlyArray<LocalModel>;
}

/** Verified models go first, in their tried order. Of unknown ones, more weights usually answer better. */
const byQuality = (a: LocalModel, b: LocalModel): number =>
  qualityRank(b.id) - qualityRank(a.id) || b.downloadBytes - a.downloadBytes;

export const groupByFit = (
  models: ReadonlyArray<LocalModel>,
  device: DeviceInfo,
): ReadonlyArray<FitGroup> => {
  const groups = Map.groupBy(models, (model) => fitOf(model, device).fit);
  return FITS.flatMap((fit) => {
    const group = groups.get(fit);
    return group ? [{ fit, models: group.toSorted(byQuality) }] : [];
  });
};
