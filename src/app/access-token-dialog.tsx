import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { AccessTokenForm } from "@/features/settings/access-token-form";
import { LOCAL_KEYS } from "@/lib/local-keys";
import { useLocalValue, writeLocal } from "@/lib/local-store";
import { usePublicConfig } from "./public-config";
import type { Route } from "./router";

const dismiss = (): void => writeLocal(LOCAL_KEYS.accessTokenDismissed, "1");

/** Asks once for the token that this server requires for AI. Settings have their own form for it. */
export const AccessTokenDialog = ({ page }: Pick<Route, "page">) => {
  const { accessTokenRequired } = usePublicConfig();
  const hasToken = useLocalValue(LOCAL_KEYS.accessToken) !== null;
  const isOnboarded = useLocalValue(LOCAL_KEYS.onboardingDone) !== null;
  const isDismissed = useLocalValue(LOCAL_KEYS.accessTokenDismissed) !== null;
  return (
    <Dialog
      open={page === "board" && accessTokenRequired && isOnboarded && !hasToken && !isDismissed}
      onOpenChange={(isOpen) => !isOpen && dismiss()}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Prieiga prie DI</DialogTitle>
          <DialogDescription>
            Šis serveris saugomas raktu. Lenta veikia ir be jo, o raktą vėliau rasite nustatymuose.
          </DialogDescription>
        </DialogHeader>
        <AccessTokenForm />
      </DialogContent>
    </Dialog>
  );
};
