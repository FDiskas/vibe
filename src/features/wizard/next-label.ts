import { countPending } from "@/features/technology/item-state";
import { isVerificationComplete, countOpenFindings } from "@/features/verification/completion";
import type { IdeaFacts, IdeaRows } from "./idea-facts";
import type { WizardStep } from "./wizard-step";

export interface NextStepText {
  /** What happens next, in plain words. */
  readonly label: string;
  /** Whose turn it is. "nobody" means that the path has ended. */
  readonly turn: "user" | "amber" | "nobody";
}

const user = (label: string): NextStepText => ({ label, turn: "user" });
const amber = (label: string): NextStepText => ({ label, turn: "amber" });
const nobody = (label: string): NextStepText => ({ label, turn: "nobody" });

const questionLabel = (
  { questionId }: Extract<WizardStep, { stage: "questions" }>,
  facts: IdeaFacts,
): NextStepText => {
  if (questionId !== null)
    return facts.postponed.some(({ id }) => id === questionId)
      ? user("Grįžti prie praleisto klausimo")
      : user("Atsakyti į klausimą");
  switch (facts.search) {
    case "active":
      return amber("Amber ruošia klausimą");
    case "problem":
      return user("Klausimo paruošti nepavyko");
    case "untried":
      return user("Gauti pirmą klausimą");
    default:
      return facts.answered.length > 0
        ? user("Pereiti prie aprašymo")
        : user("Gauti pirmą klausimą");
  }
};

const descriptionLabel = (
  { proposals }: Pick<IdeaRows, "proposals">,
  { activeKinds, description }: IdeaFacts,
): NextStepText => {
  if (activeKinds.has("precise-description")) return amber("Amber ruošia aprašymą");
  if (proposals.some(({ kind, status }) => kind === "precise" && status === "pending"))
    return user("Patvirtinti aprašymą");
  return user(description === "outdated" ? "Atnaujinti aprašymą" : "Paruošti aprašymą");
};

const analysisLabel = (
  { technologyItems }: Pick<IdeaRows, "technologyItems">,
  { activeKinds, analysis }: IdeaFacts,
): NextStepText => {
  if (activeKinds.has("analysis")) return amber("Amber tikrina įgyvendinamumą");
  if (analysis === "missing") return user("Patikrinti įgyvendinamumą");
  return user(
    countPending(technologyItems) > 0 ? "Pasirinkti technologijas" : "Peržiūrėti analizę",
  );
};

const buildLabel = ({ idea, items }: Pick<IdeaRows, "idea" | "items">): NextStepText => {
  if (countOpenFindings(items) > 0) return user("Sutvarkyti radinius");
  if (isVerificationComplete(items)) return user("Užbaigti idėją");
  return user(idea.implementationUrl ? "Patikrinti įgyvendinimą" : "Pridėti įgyvendinimo nuorodą");
};

/** The next step of an idea in the words of the board and of the wizard. */
export const nextStepText = (rows: IdeaRows, step: WizardStep, facts: IdeaFacts): NextStepText => {
  if (rows.idea.isArchived) return nobody("Archyve");
  switch (step.stage) {
    case "questions":
      return questionLabel(step, facts);
    case "conflicts":
      return user("Išspręsti prieštaravimą");
    case "description":
      return descriptionLabel(rows, facts);
    case "analysis":
      return analysisLabel(rows, facts);
    case "export":
      return user("Eksportuoti");
    case "build":
      return buildLabel(rows);
    default:
      return nobody("Idėja baigta");
  }
};
