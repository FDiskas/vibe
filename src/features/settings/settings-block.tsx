import type { ReactNode } from "react";
import { InfoTip } from "@/components/info-tip";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

interface SettingsBlockProps {
  readonly title: string;
  readonly info?: string;
  readonly children: ReactNode;
}

export const SettingsBlock = ({ title, info, children }: SettingsBlockProps) => (
  <Card className="min-w-0 gap-3 py-4">
    <CardHeader className="flex min-h-11 items-center gap-1 px-4">
      <CardTitle>
        <h2 className="text-base">{title}</h2>
      </CardTitle>
      {info && <InfoTip text={info} />}
    </CardHeader>
    <CardContent className="grid min-w-0 gap-4 px-4">{children}</CardContent>
  </Card>
);
