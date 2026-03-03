import type { InvestorGoal, GoalProgressItem } from "@aimoney/shared";

const PRIORITY_WEIGHTS = { critical: 3, important: 2, aspirational: 1 } as const;

export function computeGoalProgress(
  goals: InvestorGoal[],
  totalPortfolioValue: number,
  monthlySurplus: number,
  portfolioCAGR: number | null,
): GoalProgressItem[] {
  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth();

  // Use actual CAGR if available, else 12% (historical Indian equity average)
  const annualGrowthRate = portfolioCAGR ?? 0.12;
  const monthlyGrowthRate = Math.pow(1 + annualGrowthRate, 1 / 12) - 1;

  // Distribute portfolio across goals proportional to priority_weight * targetAmount
  const weightedTargets = goals.map((g) => ({
    ...g,
    weight: PRIORITY_WEIGHTS[g.priority] * g.targetAmount,
  }));
  const totalWeight = weightedTargets.reduce((sum, g) => sum + g.weight, 0);

  return weightedTargets.map((goal) => {
    const allocationRatio = totalWeight > 0 ? goal.weight / totalWeight : 1 / goals.length;
    const currentAllocation = totalPortfolioValue * allocationRatio;
    const progressPct = goal.targetAmount > 0
      ? Math.min((currentAllocation / goal.targetAmount) * 100, 100)
      : 0;

    const monthsRemaining = Math.max(
      0,
      (goal.targetYear - currentYear) * 12 + (11 - currentMonth),
    );

    // Project future value: FV of current allocation + FV of monthly SIP stream
    const allocatedSurplus = monthlySurplus * allocationRatio;
    const fvCurrentAllocation =
      currentAllocation * Math.pow(1 + monthlyGrowthRate, monthsRemaining);
    const fvSipStream =
      monthlyGrowthRate > 0
        ? allocatedSurplus * ((Math.pow(1 + monthlyGrowthRate, monthsRemaining) - 1) / monthlyGrowthRate)
        : allocatedSurplus * monthsRemaining;
    const projectedValue = fvCurrentAllocation + fvSipStream;

    // Required monthly SIP to hit target (given current allocation growth)
    const gap = goal.targetAmount - fvCurrentAllocation;
    let requiredMonthlySip = 0;
    if (gap > 0 && monthsRemaining > 0 && monthlyGrowthRate > 0) {
      requiredMonthlySip =
        gap / ((Math.pow(1 + monthlyGrowthRate, monthsRemaining) - 1) / monthlyGrowthRate);
    }

    return {
      name: goal.name,
      targetAmount: goal.targetAmount,
      targetYear: goal.targetYear,
      priority: goal.priority,
      currentAllocation: Math.round(currentAllocation),
      progressPct: Math.round(progressPct * 10) / 10,
      monthsRemaining,
      requiredMonthlySip: Math.max(0, Math.round(requiredMonthlySip)),
      projectedValue: Math.round(projectedValue),
      onTrack: projectedValue >= goal.targetAmount,
      shortfallOrSurplus: Math.round(projectedValue - goal.targetAmount),
    };
  });
}
