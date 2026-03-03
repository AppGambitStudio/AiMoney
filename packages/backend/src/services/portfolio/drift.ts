import type { DriftReport, AssetClass } from "@aimoney/shared";

interface RebalanceAction {
  assetClass: AssetClass;
  action: "increase_sip" | "decrease_sip" | "lumpsum_buy" | "partial_sell" | "hold";
  reason: string;
  suggestedAmount?: number;
}

export function generateRebalanceActions(
  driftReport: DriftReport[],
  monthlySurplus: number,
  strategy: "hybrid" = "hybrid",
): RebalanceAction[] {
  const actions: RebalanceAction[] = [];

  const underweight = driftReport.filter((d) => d.driftPct < 0).sort((a, b) => a.driftPct - b.driftPct);
  const overweight = driftReport.filter((d) => d.driftPct > 0).sort((a, b) => b.driftPct - a.driftPct);

  // Primary: direct new money to underweight assets
  let remainingSurplus = monthlySurplus;

  for (const item of underweight) {
    if (remainingSurplus <= 0) break;

    const deficitPct = Math.abs(item.driftPct);
    const suggestedPct = Math.min(deficitPct, 5); // Don't over-correct
    const suggestedAmount = Math.round((suggestedPct / 100) * remainingSurplus * 10) / 10;

    actions.push({
      assetClass: item.assetClass,
      action: "increase_sip",
      reason: `Underweight by ${deficitPct.toFixed(1)}%. Redirect new investment here.`,
      suggestedAmount,
    });

    remainingSurplus -= suggestedAmount;
  }

  // Secondary: sell overweight ONLY if critical drift (hybrid strategy)
  if (strategy === "hybrid") {
    for (const item of overweight) {
      if (item.isCritical) {
        actions.push({
          assetClass: item.assetClass,
          action: "partial_sell",
          reason: `Critical drift: +${item.driftPct.toFixed(1)}% overweight. Consider partial rebalancing.`,
        });
      } else {
        actions.push({
          assetClass: item.assetClass,
          action: "hold",
          reason: `Slightly overweight by ${item.driftPct.toFixed(1)}%. No action needed.`,
        });
      }
    }
  }

  return actions;
}
