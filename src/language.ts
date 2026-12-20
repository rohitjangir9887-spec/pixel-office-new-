import { createContext, useContext } from "react";
import type { Language } from "../shared/types.ts";

export const LanguageContext = createContext<Language>("hi");

export function useText() {
  const language = useContext(LanguageContext);
  return (hi: string, en: string, es = en) => ({ hi, en, es })[language];
}
