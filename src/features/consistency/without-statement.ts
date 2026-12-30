/** Takes one statement out of a decision, together with the empty list line that it leaves. */
export const withoutStatement = (decision: string, wrong: string): string => {
  const statement = wrong.trim();
  const start = decision.indexOf(statement);
  if (start === -1 || statement === "") return "";
  return (decision.slice(0, start) + decision.slice(start + statement.length))
    .replace(/^\s*(?:[-*+]|\d+[.)])\s*$/gm, "")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
};
