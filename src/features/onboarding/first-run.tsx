import { HardDriveIcon, KeyRoundIcon, SparklesIcon, type LucideIcon } from "lucide-react";
import { Link } from "@/app/link";
import { settingsPath } from "@/app/router";
import { Disclosure } from "@/components/disclosure";
import { Button } from "@/components/ui/button";
import { NewIdeaDialog } from "@/features/board/new-idea-dialog";

const FACTS: ReadonlyArray<{ icon: LucideIcon; title: string; text: string }> = [
  {
    icon: HardDriveIcon,
    title: "Idėjos gyvena jūsų naršyklėje",
    text: "Lenta veikia be interneto. Tarp įrenginių keliauja tik užšifruoti duomenys.",
  },
  {
    icon: KeyRoundIcon,
    title: "Atkūrimo frazė – vienintelis raktas",
    text: "Išsisaugokite ją nustatymų skiltyje „Duomenys“. Praradus įrenginį, kitaip duomenų neatgausite.",
  },
  {
    icon: SparklesIcon,
    title: "Amber padeda galvoti",
    text: "Ji užduoda klausimus ir ruošia aprašymą, kai pasirenkate DI tiekėją.",
  },
];

const HowItWorks = () => (
  <Disclosure title="Kaip tai veikia ir kaip prisijungti" className="w-full max-w-md">
    <div className="grid gap-4 pb-2 text-left">
      <ul className="grid gap-3">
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
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" asChild>
          <Link href={settingsPath("data")}>Jau turiu paskyrą</Link>
        </Button>
        <Button variant="outline" asChild>
          <Link href={settingsPath("ai")}>Nustatyti DI</Link>
        </Button>
      </div>
    </div>
  </Disclosure>
);

/** Stands above the columns until the board has its first idea. */
export const FirstRun = () => (
  <section
    aria-label="Pradžia"
    className="flex flex-col items-center gap-3 px-4 pt-6 pb-2 text-center"
  >
    <p className="max-w-md text-base text-pretty">
      Čia mintis klausimas po klausimo virsta tiksliu aprašymu, kurį gali įgyvendinti DI.
    </p>
    <NewIdeaDialog />
    <HowItWorks />
  </section>
);
