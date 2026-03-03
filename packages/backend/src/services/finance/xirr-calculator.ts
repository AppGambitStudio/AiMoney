import { eq, asc } from "drizzle-orm";
import { db } from "../../config/database.js";
import { portfolioSnapshots } from "../../db/schema/index.js";
import { computeXirr } from "./returns.js";
import { logger } from "../../middleware/logger.js";

/**
 * Compute an approximate portfolio-level XIRR using snapshot history.
 *
 * Strategy: treat changes in `totalInvested` between snapshots as cash flows.
 * - First snapshot: initial investment outflow (-totalInvested)
 * - Each subsequent snapshot where totalInvested changes: delta as new cash flow
 * - Today: current totalValue as terminal inflow
 *
 * This approximates true XIRR when we don't have individual transaction history.
 */
export async function computeApproximateXirr(investorId: string): Promise<number | null> {
  const snapshots = await db
    .select({
      date: portfolioSnapshots.snapshotDate,
      totalInvested: portfolioSnapshots.totalInvested,
      totalValue: portfolioSnapshots.totalValue,
    })
    .from(portfolioSnapshots)
    .where(eq(portfolioSnapshots.investorId, investorId))
    .orderBy(asc(portfolioSnapshots.snapshotDate));

  if (snapshots.length < 2) return null;

  const cashFlows: { date: Date; amount: number }[] = [];

  // First snapshot: initial outflow
  const first = snapshots[0];
  cashFlows.push({
    date: new Date(first.date),
    amount: -first.totalInvested,
  });

  // Intermediate snapshots: treat investment changes as flows
  for (let i = 1; i < snapshots.length; i++) {
    const delta = snapshots[i].totalInvested - snapshots[i - 1].totalInvested;
    if (Math.abs(delta) > 1) {
      // Only record significant changes (> ₹1 to avoid floating point noise)
      cashFlows.push({
        date: new Date(snapshots[i].date),
        amount: -delta, // investment increase = outflow (negative)
      });
    }
  }

  // Terminal value: today's portfolio value as inflow
  const last = snapshots[snapshots.length - 1];
  cashFlows.push({
    date: new Date(last.date),
    amount: last.totalValue,
  });

  if (cashFlows.length < 2) return null;

  const result = computeXirr(cashFlows);

  if (result != null) {
    logger.info(
      { investorId, xirr: (result * 100).toFixed(2), cashFlowCount: cashFlows.length },
      "Approximate XIRR computed",
    );
  }

  return result;
}
