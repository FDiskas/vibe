import { useMutation } from "@tanstack/react-query";
import { KeyRoundIcon } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api, isUnauthorized, queryClient } from "@/lib/api";
import { LOCAL_KEYS } from "@/lib/local-keys";
import { readLocal, writeLocal } from "@/lib/local-store";

/** Stores the token only when the server accepts it. */
const checkAndSave = async (token: string): Promise<void> => {
  const previous = readLocal(LOCAL_KEYS.accessToken);
  writeLocal(LOCAL_KEYS.accessToken, token);
  try {
    await api.ai.clientStatus();
  } catch (error) {
    writeLocal(LOCAL_KEYS.accessToken, previous);
    throw error;
  }
};

export const AccessTokenForm = () => {
  const [token, setToken] = useState("");
  const save = useMutation({
    mutationFn: checkAndSave,
    onSuccess: () => {
      setToken("");
      toast.success("Prieigos raktas priimtas");
      void queryClient.invalidateQueries();
    },
  });
  return (
    <form
      className="grid gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        save.mutate(token.trim());
      }}
    >
      <Label htmlFor="access-token">Serverio prieigos raktas</Label>
      <div className="flex gap-2">
        <Input
          id="access-token"
          type="password"
          autoComplete="current-password"
          value={token}
          aria-invalid={save.isError}
          onChange={(event) => setToken(event.target.value)}
        />
        <Button type="submit" disabled={token.trim() === "" || save.isPending}>
          <KeyRoundIcon />
          Įrašyti
        </Button>
      </div>
      {save.isError && (
        <p role="alert" className="text-sm text-destructive">
          {isUnauthorized(save.error)
            ? "Raktas netinka. Jis turi sutapti su serverio APP_ACCESS_TOKEN."
            : "Nepavyko pasiekti serverio. Bandykite dar kartą."}
        </p>
      )}
    </form>
  );
};
