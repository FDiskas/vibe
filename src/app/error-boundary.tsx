import { OctagonXIcon, RotateCcwIcon } from "lucide-react";
import { Component, type ReactNode } from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { sanitizeSecrets } from "@/shared/sanitize";

interface ErrorBoundaryState {
  readonly error: Error | null;
}

export class ErrorBoundary extends Component<{ readonly children: ReactNode }, ErrorBoundaryState> {
  override state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    return { error: error instanceof Error ? error : new Error(String(error)) };
  }

  override render(): ReactNode {
    const { error } = this.state;
    if (!error) return this.props.children;
    return (
      <main className="mx-auto max-w-lg p-4 pt-16">
        <Alert variant="destructive">
          <OctagonXIcon />
          <AlertTitle>Šio lango parodyti nepavyko</AlertTitle>
          <AlertDescription className="grid gap-3">
            <p>Jūsų duomenys liko įrenginyje. Įkelkite puslapį iš naujo.</p>
            <pre className="max-w-full overflow-x-auto font-mono text-xs whitespace-pre-wrap">
              {error.name}: {sanitizeSecrets(error.message)}
            </pre>
            <Button className="justify-self-start" onClick={() => location.reload()}>
              <RotateCcwIcon />
              Įkelti iš naujo
            </Button>
          </AlertDescription>
        </Alert>
      </main>
    );
  }
}
