import type { ReactNode } from "react";

interface SectionBlockProps {
  readonly title: string;
  /** Controls that change the content of the section. */
  readonly actions?: ReactNode;
  readonly children: ReactNode;
}

export const SectionBlock = ({ title, actions, children }: SectionBlockProps) => (
  <section className="grid min-w-0 gap-3">
    <div className="flex min-h-11 flex-wrap items-center justify-between gap-x-2">
      <h3 className="text-base leading-snug font-semibold">{title}</h3>
      {actions && <div className="-mr-2 flex items-center">{actions}</div>}
    </div>
    {children}
  </section>
);
