import { useMutation } from "@tanstack/react-query";
import { QrCodeIcon, RefreshCwIcon } from "lucide-react";
import { useMemo } from "react";
import { renderSVG } from "uqr";
import { usePublicConfig } from "@/app/public-config";
import { CopyIconButton } from "@/components/copy-button";
import { Button } from "@/components/ui/button";
import { useEvolu } from "@/db/evolu";
import { describeError, isUnauthorized } from "@/lib/api";
import { formatElapsed } from "@/lib/format";
import { LOCAL_KEYS } from "@/lib/local-keys";
import { readLocal } from "@/lib/local-store";
import { useNow } from "@/lib/use-now";
import { PAIRING_TTL_MS } from "@/shared/limits";
import { createPairingLink } from "./pairing-client";

interface ActivePairing {
  readonly link: string;
  readonly expiresAt: number;
}

const PairingCode = ({ pairing, onRenew }: { pairing: ActivePairing; onRenew: () => void }) => {
  const now = useNow(true);
  const svg = useMemo(() => renderSVG(pairing.link, { border: 2 }), [pairing.link]);
  const remainingMs = pairing.expiresAt - now;
  if (remainingMs <= 0) {
    return (
      <div className="grid justify-items-start gap-2">
        <p className="text-sm text-muted-foreground">Kodo galiojimas baigėsi.</p>
        <Button variant="outline" onClick={onRenew}>
          <RefreshCwIcon />
          Naujas kodas
        </Button>
      </div>
    );
  }
  return (
    <div className="grid justify-items-center gap-3">
      <div
        role="img"
        aria-label="QR kodas kitam įrenginiui"
        className="w-56 overflow-hidden rounded-md border bg-white [&>svg]:block"
        dangerouslySetInnerHTML={{ __html: svg }}
      />
      <p className="text-center text-sm text-muted-foreground">
        Nuskaitykite telefono kamera. Galioja vieną kartą, dar{" "}
        <span className="tabular-nums">{formatElapsed(remainingMs)}</span>.
      </p>
      <div className="flex w-full min-w-0 items-center gap-1 rounded-md bg-muted pl-3">
        <code className="min-w-0 flex-1 truncate font-mono text-xs">{pairing.link}</code>
        <CopyIconButton text={pairing.link} label="Kopijuoti nuorodą" />
      </div>
    </div>
  );
};

/** Lets another browser open the same account by scanning a short code. */
export const PairingPanel = () => {
  const { appOwner } = useEvolu();
  const { relayUrl } = usePublicConfig();
  const pairing = useMutation({
    mutationFn: async (): Promise<ActivePairing> => {
      const link = await createPairingLink({
        mnemonic: appOwner.mnemonic,
        accessToken: readLocal(LOCAL_KEYS.accessToken),
      });
      return { link, expiresAt: Date.now() + PAIRING_TTL_MS };
    },
  });
  if (!relayUrl) {
    return (
      <p className="text-sm text-muted-foreground">
        Kitas įrenginys negautų duomenų, nes serveryje nenustatytas sinchronizavimas
        (EVOLU_RELAY_URL).
      </p>
    );
  }
  if (pairing.data) return <PairingCode pairing={pairing.data} onRenew={() => pairing.mutate()} />;
  return (
    <div className="grid justify-items-start gap-2">
      <Button disabled={pairing.isPending} onClick={() => pairing.mutate()}>
        <QrCodeIcon />
        Rodyti QR kodą
      </Button>
      {pairing.isError && (
        <p role="alert" className="text-sm break-words text-destructive">
          {isUnauthorized(pairing.error)
            ? "Pirma įrašykite serverio prieigos raktą DI skiltyje."
            : `Nepavyko sukurti kodo: ${describeError(pairing.error).message}`}
        </p>
      )}
    </div>
  );
};
