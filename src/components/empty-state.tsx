import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

interface EmptyStateProps {
  readonly icon: LucideIcon;
  readonly title: string;
  readonly children?: ReactNode;
}

export const EmptyState = ({ icon: Icon, title, children }: EmptyStateProps) => (
  <div className="flex flex-col items-center gap-3 px-4 py-6 text-center text-sm text-muted-foreground">
    <Icon className="size-6" aria-hidden />
    <p>{title}</p>
    {children}
  </div>
);
