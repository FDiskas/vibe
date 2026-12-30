/**
 * Puts the true statement in the place of the false one. The other sentences of the decision stay.
 * When the false statement is only a loose quote, the whole decision gives way.
 */
export const replaceStatement = (decision: string, wrong: string, right: string): string => {
  const start = decision.indexOf(wrong.trim());
  if (start === -1 || wrong.trim() === "") return right.trim();
  const end = start + wrong.trim().length;
  return `${decision.slice(0, start)}${right.trim()}${decision.slice(end)}`.trim();
};
