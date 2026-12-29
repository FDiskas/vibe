import { useMutation } from "@tanstack/react-query";
import { Loader2Icon, LogInIcon } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { boardPath, navigate } from "@/app/router";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useEvoluApp } from "@/db/evolu";
import { describeJoinError, joinAccount } from "./join-account";

export const JoinForm = () => {
  const app = useEvoluApp();
  const [text, setText] = useState("");
  const join = useMutation({
    mutationFn: (value: string) => joinAccount(app, value),
    networkMode: "always",
    onSuccess: () => {
      setText("");
      toast.success("Paskyra atverta. Duomenys atsiras juos atsiuntus.");
      navigate(boardPath);
    },
  });
  return (
    <form
      className="grid gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        join.mutate(text);
      }}
    >
      <Label htmlFor="join-text">Atkūrimo frazė arba nuoroda iš QR kodo</Label>
      <Textarea
        id="join-text"
        autoCapitalize="none"
        autoComplete="off"
        spellCheck={false}
        value={text}
        aria-invalid={join.isError}
        onChange={(event) => setText(event.target.value)}
      />
      {join.isError && (
        <p role="alert" className="text-sm text-destructive">
          {describeJoinError(join.error)}
        </p>
      )}
      <Button
        type="submit"
        variant="outline"
        className="justify-self-start"
        disabled={text.trim() === "" || join.isPending}
      >
        {join.isPending ? <Loader2Icon className="motion-safe:animate-spin" /> : <LogInIcon />}
        Atverti paskyrą
      </Button>
    </form>
  );
};
