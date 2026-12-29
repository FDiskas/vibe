import { ChartColumnIcon, DatabaseIcon, SettingsIcon } from "lucide-react";
import { Suspense } from "react";
import { navigate, settingsPath, type SettingsTab } from "@/app/router";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { StatsTab } from "@/features/stats/stats-tab";
import { AiTab } from "./ai-tab";
import { DataTab } from "./data-tab";

const TABS = [
  { value: "ai", label: "Pagrindiniai", icon: SettingsIcon, content: AiTab },
  { value: "data", label: "Duomenys", icon: DatabaseIcon, content: DataTab },
  {
    value: "stats",
    label: "Statistika",
    icon: ChartColumnIcon,
    content: StatsTab,
  },
] as const;

export const SettingsPage = ({ tab }: { readonly tab: SettingsTab }) => (
  <main className="min-h-0 flex-1 overflow-y-auto">
    <div className="mx-auto w-full max-w-7xl p-4 pb-16 sm:px-6 md:pb-6">
      <h1 className="mb-4 text-2xl leading-snug font-semibold">Nustatymai</h1>
      <Tabs value={tab} onValueChange={(value) => navigate(settingsPath(value as SettingsTab))}>
        <TabsList className="mb-4 grid h-auto! w-full grid-cols-3 sm:inline-flex sm:w-fit">
          {TABS.map(({ value, label, icon: Icon }) => (
            <TabsTrigger
              key={value}
              value={value}
              className="min-w-0 max-sm:px-1 max-sm:text-xs sm:px-5"
            >
              <Icon />
              {label}
            </TabsTrigger>
          ))}
        </TabsList>
        {TABS.map(({ value, content: Content }) => (
          <TabsContent key={value} value={value}>
            <Suspense fallback={<Skeleton className="h-64 w-full" />}>
              <Content />
            </Suspense>
          </TabsContent>
        ))}
      </Tabs>
    </div>
  </main>
);
