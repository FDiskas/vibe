import { useEvolu } from "@/db/evolu";
import { automationPlanOf } from "@/features/automation/level";
import {
  canBeAutomatic,
  isLocalOnly,
  TRIGGER_LABELS,
  triggerOf,
  TRIGGERS,
  type Trigger,
} from "@/features/automation/triggers";
import { JOB_KIND_LABELS } from "@/features/jobs/job-view";
import { saveSettings, useSettings } from "@/features/settings/setting-store";
import { INTERNAL_KINDS, JOB_KINDS, type JobKind } from "@/shared/statuses";
import { internal, localKindBlocker, usualTier } from "./policy";
import { TIERS, tiers, type Tier } from "./route";

const COLUMNS =
  "grid grid-cols-[repeat(3,minmax(0,1fr))_8rem] items-center @md:grid-cols-[minmax(0,1fr)_repeat(3,13%)_8rem]";

const TierChoice = ({ kind, tier }: { readonly kind: JobKind; readonly tier: Tier }) => {
  const db = useEvolu();
  const settings = useSettings();
  return (
    <label className="grid min-h-11 cursor-pointer place-items-center has-checked:bg-primary/10 has-disabled:cursor-not-allowed">
      <input
        className="size-4 accent-primary"
        type="radio"
        name={kind}
        aria-label={`${JOB_KIND_LABELS[kind].name} · ${tiers[tier]}`}
        disabled={tier === "local" && localKindBlocker(kind) !== null}
        checked={usualTier(kind, settings) === tier}
        onChange={() => saveSettings(db, { policy: { ...settings.policy, [kind]: tier } })}
      />
    </label>
  );
};

const TriggerChoice = ({ kind }: { readonly kind: JobKind }) => {
  const db = useEvolu();
  const { triggers } = useSettings();
  return (
    <select
      aria-label={`${JOB_KIND_LABELS[kind].name} · paleidimas`}
      value={triggerOf(kind, triggers)}
      onChange={({ target }) =>
        saveSettings(db, { triggers: { ...triggers, [kind]: target.value as Trigger } })
      }
      className="h-11 w-full min-w-0 rounded-md border bg-background px-2 text-foreground"
    >
      {TRIGGERS.map((trigger) => {
        const hasNoEvent = trigger === "auto" && !canBeAutomatic(kind);
        return (
          <option key={trigger} value={trigger} disabled={hasNoEvent}>
            {TRIGGER_LABELS[trigger]}
            {hasNoEvent && " (nėra įvykio)"}
          </option>
        );
      })}
    </select>
  );
};

const useRowNotes = (kind: JobKind): string[] => {
  const settings = useSettings();
  const { level, cap } = automationPlanOf(settings);
  const blocker = localKindBlocker(kind);
  const notes = blocker ? [`Lokalus negalimas: ${blocker}`] : [];
  const isPaid = usualTier(kind, settings) !== "local";
  if (!isPaid || triggerOf(kind, settings.triggers) !== "auto") return notes;
  return [
    ...notes,
    level !== "off" && cap > 0 && !isLocalOnly(kind)
      ? "Automatiškai naudos mokamą API, kol užteks biudžeto"
      : "Automatiškai veiks tik su pakopa „Lokalus“",
  ];
};

const PolicyRow = ({ kind }: { readonly kind: JobKind }) => {
  const notes = useRowNotes(kind);
  return (
    <div className="py-1">
      <div className={COLUMNS}>
        <span className="col-span-4 pt-1 pr-1 font-medium [overflow-wrap:anywhere] @md:col-span-1 @md:pt-0 @md:font-normal">
          {JOB_KIND_LABELS[kind].name}
        </span>
        {TIERS.map((tier) => (
          <TierChoice key={tier} kind={kind} tier={tier} />
        ))}
        <TriggerChoice kind={kind} />
      </div>
      {notes.map((note) => (
        <p key={note} className="py-1 text-muted-foreground">
          {note}
        </p>
      ))}
    </div>
  );
};

interface JobGroup {
  readonly title: string;
  readonly kinds: ReadonlyArray<JobKind>;
}

const JOB_GROUPS: ReadonlyArray<JobGroup> = [
  { title: "Darbas su idėja", kinds: JOB_KINDS.filter((kind) => !internal(kind)) },
  { title: "Vidinis DI kontekstas", kinds: INTERNAL_KINDS },
];

const PolicyGroup = ({ title, kinds }: JobGroup) => (
  <section className="@container min-w-0">
    <h3 className="text-sm font-medium">{title}</h3>
    <div className={`${COLUMNS} py-2 text-center text-muted-foreground`}>
      <span className="hidden text-left @md:block">Darbas</span>
      {TIERS.map((tier) => (
        <span key={tier}>{tiers[tier]}</span>
      ))}
      <span>Paleidimas</span>
    </div>
    <div className="divide-y border-t">
      {kinds.map((kind) => (
        <PolicyRow key={kind} kind={kind} />
      ))}
    </div>
  </section>
);

/** Which tier each job uses and what starts it. */
export const PolicyTable = () => (
  <div className="grid gap-x-10 gap-y-6 text-xs lg:grid-cols-2 lg:items-start">
    {JOB_GROUPS.map((group) => (
      <PolicyGroup key={group.title} {...group} />
    ))}
  </div>
);
