import {
  HardDriveIcon,
  KeyRoundIcon,
  LogInIcon,
  SparklesIcon,
  type LucideIcon,
} from "lucide-react";
import { navigate, settingsPath, type SettingsTab } from "@/app/router";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { LOCAL_KEYS } from "@/lib/local-keys";
import { useLocalValue, writeLocal } from "@/lib/local-store";

const FACTS: ReadonlyArray<{ icon: LucideIcon; title: string; text: string }> = [
  {
    icon: HardDriveIcon,
    title: "Idėjos gyvena jūsų naršyklėje",
    text: "Lenta veikia be interneto. Tarp įrenginių keliauja tik užšifruoti duomenys.",
  },
  {
    icon: KeyRoundIcon,
    title: "Atkūrimo frazė – vienintelis raktas",
    text: "Išsisaugokite ją skiltyje „Duomenys“. Praradus įrenginį, kitaip duomenų neatgausite.",
  },
  {
    icon: SparklesIcon,
    title: "Amber padeda galvoti",
    text: "Ji užduoda klausimus ir ruošia aprašymą, kai pasirenkate DI tiekėją.",
  },
];

const finish = (): void => writeLocal(LOCAL_KEYS.onboardingDone, "1");
const finishIn = (tab: SettingsTab): void => {
  finish();
  navigate(settingsPath(tab));
};

export const OnboardingDialog = () => {
  const isDone = useLocalValue(LOCAL_KEYS.onboardingDone) !== null;
  return (
    <Dialog open={!isDone} onOpenChange={(isOpen) => !isOpen && finish()}>
      <DialogContent className="max-h-[calc(100dvh-1rem)] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Sveiki!</DialogTitle>
          <DialogDescription>
            Čia mintis virsta tiksliu aprašymu, kurį gali įgyvendinti DI.
          </DialogDescription>
        </DialogHeader>
        <ul className="grid gap-4">
          {FACTS.map(({ icon: Icon, title, text }) => (
            <li key={title} className="flex gap-3 text-sm">
              <Icon className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />
              <div>
                <p className="font-medium">{title}</p>
                <p className="text-muted-foreground">{text}</p>
              </div>
            </li>
          ))}
        </ul>
        <DialogFooter className="flex-wrap">
          <Button variant="ghost" className="sm:mr-auto" onClick={() => finishIn("data")}>
            <LogInIcon />
            Jau turiu paskyrą
          </Button>
          <Button variant="outline" onClick={finish}>
            Pradėti be DI
          </Button>
          <Button onClick={() => finishIn("ai")}>
            <SparklesIcon />
            Nustatyti DI
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
