import { InlineMarkdown } from "@/components/markdown/inline-markdown";
import type { WordingDifference } from "@/features/consistency/check-record";

interface DriftNotesProps {
  readonly differences: ReadonlyArray<WordingDifference>;
}

/** Tells where the text says something else than its decision. No decision is in question here. */
export const DriftNotes = ({ differences }: DriftNotesProps) =>
  differences.length > 0 && (
    <section
      aria-label="Formuluočių skirtumai"
      className="grid min-w-0 gap-2 rounded-lg border p-4 text-sm"
    >
      <h4 className="font-semibold">Formuluočių skirtumai: {differences.length}</h4>
      <p className="text-muted-foreground">
        Tai ne prieštaravimai. Aprašymo žodžiai kai kur nukrypsta nuo sprendimo.
      </p>
      <ul className="divide-y">
        {differences.map(({ decision, description, note }) => (
          <li
            key={`${decision}${description}${note}`}
            className="grid gap-1 py-2 [overflow-wrap:anywhere]"
          >
            <p>
              <InlineMarkdown markdown={note} />
            </p>
            <p className="text-xs text-muted-foreground">
              Sprendimas: <InlineMarkdown markdown={decision} />
            </p>
            <p className="text-xs text-muted-foreground">
              {description === null ? (
                "Aprašyme to nėra"
              ) : (
                <>
                  Aprašyme: <InlineMarkdown markdown={description} />
                </>
              )}
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
