import { useWizard } from "../use-wizard";
import { AnalysisReview } from "./analysis-review";
import { AnalysisStart } from "./analysis-start";

/** The feasibility check and the technologies are one step, because one job answers both. */
export const AnalysisStep = () => {
  const report = useWizard().rows.reports.at(-1);
  return report ? <AnalysisReview key={report.id} report={report} /> : <AnalysisStart />;
};
