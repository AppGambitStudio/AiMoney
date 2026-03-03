import { createContext, useContext, useState, useCallback } from "react";

interface PrivacyModeValue {
  hidden: boolean;
  toggle: () => void;
  mask: (value: string | number, type?: "currency" | "percent" | "number") => string;
}

const MASK = "****";

export const PrivacyModeContext = createContext<PrivacyModeValue>({
  hidden: false,
  toggle: () => {},
  mask: (v) => String(v),
});

export function usePrivacyModeState(): PrivacyModeValue {
  const [hidden, setHidden] = useState(() => {
    return localStorage.getItem("aimoney_privacy") === "true";
  });

  const toggle = useCallback(() => {
    setHidden((prev) => {
      const next = !prev;
      localStorage.setItem("aimoney_privacy", String(next));
      return next;
    });
  }, []);

  const mask = useCallback(
    (value: string | number, type?: "currency" | "percent" | "number") => {
      if (!hidden) return String(value);
      if (type === "currency") return `₹${MASK}`;
      if (type === "percent") return `${MASK}%`;
      return MASK;
    },
    [hidden],
  );

  return { hidden, toggle, mask };
}

export function usePrivacyMode() {
  return useContext(PrivacyModeContext);
}
