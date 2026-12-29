import { useId, type ComponentProps } from "react";
import { Button } from "@/components/ui/button";

interface ActionButtonProps extends Omit<ComponentProps<typeof Button>, "disabled"> {
  /** Why the button does not work now, or null when it works. */
  readonly disabledReason: string | null;
}

/** A button that tells the reason next to it while it is disabled. */
export const ActionButton = ({ disabledReason, ...props }: ActionButtonProps) => {
  const reasonId = useId();
  return (
    <>
      {disabledReason !== null && (
        <span id={reasonId} className="text-xs text-muted-foreground">
          {disabledReason}
        </span>
      )}
      <Button
        disabled={disabledReason !== null}
        aria-describedby={disabledReason === null ? undefined : reasonId}
        {...props}
      />
    </>
  );
};
