import type { ComponentProps, MouseEvent } from "react";
import { navigate } from "./router";

const opensElsewhere = (event: MouseEvent): boolean =>
  event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey;

/** A real link that opens inside the app without a page load. */
export const Link = ({
  href,
  children,
  onClick,
  ...props
}: ComponentProps<"a"> & { readonly href: string }) => (
  <a
    href={href}
    onClick={(event) => {
      onClick?.(event);
      if (opensElsewhere(event)) return;
      event.preventDefault();
      navigate(href);
    }}
    {...props}
  >
    {children}
  </a>
);
