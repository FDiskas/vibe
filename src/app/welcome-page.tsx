import { useMutation } from "@tanstack/react-query";
import { createOwnerSecret } from "@evolu/common";
import { Loader2Icon, PlusIcon, SmartphoneIcon } from "lucide-react";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { run, useAppOwners, useEvoluApp } from "@/db/evolu";
import { describeJoinError, joinAccount } from "@/features/pairing/join-account";
import { takePendingCode } from "@/features/pairing/pending-code";
import { JoinForm } from "@/features/pairing/join-form";
import { LOCAL_KEYS } from "@/lib/local-keys";
import { writeLocal } from "@/lib/local-store";

/** Shown while no account is open: after scanning a pairing code, or after removing the account. */
export const WelcomePage = () => {
  const app = useEvoluApp();
  const owners = useAppOwners();
  const { mutate, isPending, error } = useMutation({
    mutationFn: (code: string) => joinAccount(app, code),
    networkMode: "always",
    onSuccess: () => writeLocal(LOCAL_KEYS.onboardingDone, "1"),
  });
  useEffect(() => {
    const code = takePendingCode();
    if (code) mutate(code);
  }, [mutate]);

  if (isPending) {
    return (
      <main className="flex h-dvh items-center justify-center gap-2 text-sm text-muted-foreground">
        <Loader2Icon className="size-4 motion-safe:animate-spin" />
        Jungiama prie jūsų paskyros…
      </main>
    );
  }
  return (
    <main className="mx-auto grid max-w-md gap-4 p-4 pt-16">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <SmartphoneIcon className="size-5 text-primary" />
            Atverkite savo paskyrą
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-6">
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {describeJoinError(error)}
            </p>
          )}
          <JoinForm />
          <div className="flex flex-wrap gap-2">
            {owners[0] && (
              <Button variant="outline" onClick={() => app.open(owners[0]!.id)}>
                Likti prie šio įrenginio paskyros
              </Button>
            )}
            <Button variant="ghost" onClick={() => app.add(createOwnerSecret(run.deps))}>
              <PlusIcon />
              Kurti naują paskyrą
            </Button>
          </div>
        </CardContent>
      </Card>
    </main>
  );
};
