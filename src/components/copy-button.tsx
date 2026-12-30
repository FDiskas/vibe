import { CheckIcon, CopyIcon } from "lucide-react";
import { useState, type ComponentProps } from "react";
import { IconButton } from "@/components/icon-button";
import { Button } from "@/components/ui/button";
import { copyText } from "@/lib/clipboard";

const COPIED_VISIBLE_MS = 2000;

const useCopy = (text: string, onCopied?: () => void) => {
  const [isCopied, setIsCopied] = useState(false);
  const copy = async (): Promise<void> => {
    if (!(await copyText(text))) return;
    setIsCopied(true);
    onCopied?.();
    setTimeout(() => setIsCopied(false), COPIED_VISIBLE_MS);
  };
  return { copy, icon: isCopied ? <CheckIcon /> : <CopyIcon /> };
};

interface CopyProps {
  readonly text: string;
  readonly label: string;
}

interface CopyButtonProps
  extends CopyProps, Omit<ComponentProps<typeof Button>, "children" | "onClick"> {
  readonly onCopied?: () => void;
}

export const CopyButton = ({ text, label, onCopied, ...props }: CopyButtonProps) => {
  const { copy, icon } = useCopy(text, onCopied);
  return (
    <Button type="button" onClick={copy} {...props}>
      {icon}
      {label}
    </Button>
  );
};

export const CopyIconButton = ({ text, label }: CopyProps) => {
  const { copy, icon } = useCopy(text);
  return <IconButton label={label} icon={icon} onClick={copy} />;
};
