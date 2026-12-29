import { SettingsIcon } from "lucide-react";
import { navigate, settingsPath } from "@/app/router";
import { Button } from "@/components/ui/button";

/** A download needs a consent, and Settings is the place that asks for it. */
export const DownloadModelButton = () => (
  <Button type="button" variant="ghost" onClick={() => navigate(settingsPath("ai"))}>
    <SettingsIcon />
    Atsisiųsti DI nustatymuose
  </Button>
);
