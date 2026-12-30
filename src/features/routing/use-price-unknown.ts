import { useRouting } from "./use-routing";

/** True when no price is known for the main work, so automation cannot promise to hold the cap. */
export const useIsPriceUnknown = (): boolean => {
  const { plan, hasApi } = useRouting("question-generation");
  return hasApi && plan().estimate === null;
};
