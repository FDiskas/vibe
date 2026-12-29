import type { ReactNode } from "react";
import { cn } from "cn";
import { InfoTip } from "@/components/info-tip";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

interface SettingsBlockProps {
  readonly title: string;
  readonly info?: string;
  readonly className?: string;
  readonly children: ReactNode;
}

/** Uses the width of the screen: two columns where they fit. */
export const SettingsGrid = ({ children }: { readonly children: ReactNode }) => (
  <div className="grid min-w-0 gap-4 lg:grid-cols-2 lg:items-start">{children}</div>
);

export const SettingsBlock = ({ title, info, className, children }: SettingsBlockProps) => (
  <Card className={cn("min-w-0 gap-3 py-4", className)}>
    <CardHeader className="flex min-h-11 items-center gap-1 px-4">
      <CardTitle>
        <h2 className="text-base">{title}</h2>
      </CardTitle>
      {info && <InfoTip text={info} />}
    </CardHeader>
    <CardContent className="grid min-w-0 gap-4 px-4">{children}</CardContent>
  </Card>
);
