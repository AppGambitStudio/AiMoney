import type { AssetClass, AllocationBreakdown, DriftReport } from "@aimoney/shared";

interface HoldingForMetrics {
  assetClass: AssetClass;
  currentValue?: number;
  investedValue: number;
  pnl?: number;
}

export function computeAllocationBreakdown(holdings: HoldingForMetrics[]): AllocationBreakdown[] {
  const totalValue = holdings.reduce((sum, h) => sum + (h.currentValue ?? h.investedValue), 0);

  const grouped = new Map<AssetClass, { value: number; count: number }>();

  for (const holding of holdings) {
    const value = holding.currentValue ?? holding.investedValue;
    const existing = grouped.get(holding.assetClass) ?? { value: 0, count: 0 };
    grouped.set(holding.assetClass, {
      value: existing.value + value,
      count: existing.count + 1,
    });
  }

  return Array.from(grouped.entries()).map(([assetClass, data]) => ({
    assetClass,
    value: data.value,
    pct: totalValue > 0 ? (data.value / totalValue) * 100 : 0,
    holdingCount: data.count,
  }));
}

export function computeDriftReport(
  allocation: AllocationBreakdown[],
  targets: Array<{ assetClass: AssetClass; targetPct: number; criticalDriftPct: number }>,
): DriftReport[] {
  return targets.map((target) => {
    const actual = allocation.find((a) => a.assetClass === target.assetClass);
    const actualPct = actual?.pct ?? 0;
    const driftPct = actualPct - target.targetPct;

    return {
      assetClass: target.assetClass,
      targetPct: target.targetPct,
      actualPct: Math.round(actualPct * 100) / 100,
      driftPct: Math.round(driftPct * 100) / 100,
      isOverweight: driftPct > 0,
      isCritical: Math.abs(driftPct) >= target.criticalDriftPct,
    };
  });
}
