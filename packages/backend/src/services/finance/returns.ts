import { xirr as calculateXirr } from "node-irr";

interface CashFlow {
  date: Date;
  amount: number; // negative for investment, positive for redemption
}

export function computeXirr(cashFlows: CashFlow[]): number | null {
  if (cashFlows.length < 2) return null;

  try {
    const result = calculateXirr(
      cashFlows.map((cf) => ({ amount: cf.amount, date: cf.date })),
    );
    return typeof result.rate === "number" && isFinite(result.rate) ? result.rate : null;
  } catch {
    return null;
  }
}

export function computeCagr(
  initialValue: number,
  finalValue: number,
  years: number,
): number | null {
  if (initialValue <= 0 || finalValue <= 0 || years <= 0) return null;
  return Math.pow(finalValue / initialValue, 1 / years) - 1;
}

export function computeAbsoluteReturn(invested: number, current: number): number {
  if (invested === 0) return 0;
  return ((current - invested) / invested) * 100;
}

export function computeAnnualizedReturn(absoluteReturnPct: number, days: number): number {
  if (days <= 0) return 0;
  const years = days / 365.25;
  return (Math.pow(1 + absoluteReturnPct / 100, 1 / years) - 1) * 100;
}
