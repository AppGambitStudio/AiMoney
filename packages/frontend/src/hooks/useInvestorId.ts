import { createContext, useContext, useState, useCallback } from "react";

const STORAGE_KEY = "aimoney_investor_id";

export interface InvestorIdContextValue {
  investorId: string | undefined;
  setInvestorId: (id: string) => void;
  clearInvestorId: () => void;
}

export const InvestorIdContext = createContext<InvestorIdContextValue>({
  investorId: undefined,
  setInvestorId: () => {},
  clearInvestorId: () => {},
});

export function useInvestorIdState(): InvestorIdContextValue {
  const [investorId, setInvestorIdState] = useState<string | undefined>(() => {
    return localStorage.getItem(STORAGE_KEY) ?? undefined;
  });

  const setInvestorId = useCallback((id: string) => {
    localStorage.setItem(STORAGE_KEY, id);
    setInvestorIdState(id);
  }, []);

  const clearInvestorId = useCallback(() => {
    localStorage.removeItem(STORAGE_KEY);
    setInvestorIdState(undefined);
  }, []);

  return { investorId, setInvestorId, clearInvestorId };
}

export function useInvestorId() {
  return useContext(InvestorIdContext);
}
