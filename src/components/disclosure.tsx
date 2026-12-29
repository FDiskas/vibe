import { ChevronRightIcon } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "cn";

interface DisclosureProps extends Omit<ComponentProps<"details">, "title"> {
  readonly title: ReactNode;
}

/** Details that most people do not need each time. They stay one press away. */
export const Disclosure = ({ title, className, children, ...props }: DisclosureProps) => (
  <details className={cn("group/disclosure min-w-0", className)} {...props}>
    <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-md text-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 [&::-webkit-details-marker]:hidden">
      <ChevronRightIcon
        className="size-4 shrink-0 transition-transform group-open/disclosure:rotate-90"
        aria-hidden
      />
      <span className="min-w-0 [overflow-wrap:anywhere]">{title}</span>
    </summary>
    {children}
  </details>
);
