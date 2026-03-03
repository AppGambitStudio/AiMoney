import { db } from "../../config/database.js";
import { portfolioSnapshots, holdings } from "../../db/schema/index.js";
import type { UnifiedHolding } from "@aimoney/shared";
import { computeAllocationBreakdown, computeDriftReport } from "../finance/metrics.js";
import { logger } from "../../middleware/logger.js";
import { eq } from "drizzle-orm";
import { targetAllocations } from "../../db/schema/index.js";
import { computeApproximateXirr } from "../finance/xirr-calculator.js";

export async function createSnapshot(investorId: string, unifiedHoldings: UnifiedHolding[]) {
  const totalValue = unifiedHoldings.reduce(
    (sum, h) => sum + (h.currentValue ?? h.investedValue),
    0,
  );
  const totalInvested = unifiedHoldings.reduce((sum, h) => sum + h.investedValue, 0);
  const totalPnl = totalValue - totalInvested;
  const totalPnlPct = totalInvested > 0 ? (totalPnl / totalInvested) * 100 : 0;
  const dayChange = unifiedHoldings.reduce((sum, h) => sum + (h.dayChange ?? 0), 0);
  const dayChangePct = totalValue > 0 ? (dayChange / (totalValue - dayChange)) * 100 : undefined;

  const allocation = computeAllocationBreakdown(unifiedHoldings);

  // Fetch targets for drift calculation
  const targets = await db.query.targetAllocations.findMany({
    where: eq(targetAllocations.investorId, investorId),
  });

  const driftReport = computeDriftReport(
    allocation,
    targets.map((t) => ({
      assetClass: t.assetClass as any,
      targetPct: t.targetPct,
      criticalDriftPct: t.criticalDriftPct,
    })),
  );

  // Build allocation breakdown as JSONB
  const allocationBreakdown: Record<string, { value: number; pct: number; holdingCount: number }> =
    {};
  for (const a of allocation) {
    allocationBreakdown[a.assetClass] = {
      value: a.value,
      pct: a.pct,
      holdingCount: a.holdingCount,
    };
  }

  // Build drift as JSONB
  const driftJson: Record<string, object> = {};
  for (const d of driftReport) {
    driftJson[d.assetClass] = {
      targetPct: d.targetPct,
      actualPct: d.actualPct,
      driftPct: d.driftPct,
      isOverweight: d.isOverweight,
      isCritical: d.isCritical,
    };
  }

  // Insert snapshot
  const [snapshot] = await db
    .insert(portfolioSnapshots)
    .values({
      investorId,
      snapshotDate: new Date(),
      totalValue,
      totalInvested,
      totalPnl,
      totalPnlPct: Math.round(totalPnlPct * 100) / 100,
      dayChange,
      dayChangePct: dayChangePct != null ? Math.round(dayChangePct * 100) / 100 : undefined,
      allocationBreakdown: allocationBreakdown,
      driftReport: driftJson,
    })
    .returning();

  // Insert holdings
  if (unifiedHoldings.length > 0) {
    await db.insert(holdings).values(
      unifiedHoldings.map((h) => ({
        investorId,
        snapshotId: snapshot.id,
        broker: h.broker,
        instrumentToken: h.instrumentToken,
        exchange: h.exchange,
        tradingSymbol: h.tradingSymbol,
        instrumentName: h.instrumentName,
        assetClass: h.assetClass,
        mfCategory: h.mfCategory,
        quantity: h.quantity,
        avgPrice: h.avgPrice,
        currentPrice: h.currentPrice,
        currentValue: h.currentValue,
        investedValue: h.investedValue,
        pnl: h.pnl,
        pnlPct: h.pnlPct,
        dayChange: h.dayChange,
        dayChangePct: h.dayChangePct,
      })),
    );
  }

  // Compute and store approximate XIRR (non-blocking)
  try {
    const xirrValue = await computeApproximateXirr(investorId);
    if (xirrValue != null) {
      await db
        .update(portfolioSnapshots)
        .set({ xirr: Math.round(xirrValue * 10000) / 10000 })
        .where(eq(portfolioSnapshots.id, snapshot.id));
      snapshot.xirr = Math.round(xirrValue * 10000) / 10000;
    }
  } catch (err) {
    logger.warn({ err, investorId }, "XIRR computation failed — snapshot created without XIRR");
  }

  logger.info(
    {
      snapshotId: snapshot.id,
      totalValue,
      holdingsCount: unifiedHoldings.length,
      xirr: snapshot.xirr,
    },
    "Portfolio snapshot created",
  );

  return snapshot;
}
