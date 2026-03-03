import { Hono } from "hono";
import { eq, desc, asc } from "drizzle-orm";
import { db } from "../config/database.js";
import { portfolioSnapshots, holdings, targetAllocations, investors } from "../db/schema/index.js";
import { successResponse, errorResponse } from "@aimoney/shared";
import type { InvestorProfile } from "@aimoney/shared";
import { fetchUnifiedHoldings } from "../services/portfolio/aggregator.js";
import { createSnapshot } from "../services/portfolio/snapshot.js";
import { computeGoalProgress } from "../services/finance/goals.js";
import { computeCagr } from "../services/finance/returns.js";
import { getLatestRebalanceRec, startRebalanceGeneration } from "../services/portfolio/rebalance-advisor.js";
import { fetchAvailableCash } from "../services/portfolio/margins.js";
import { refreshLtpPrices } from "../services/portfolio/ltp-refresh.js";
import { zerodhaService } from "../services/mcp/zerodha.js";
import { logger } from "../middleware/logger.js";

export const portfolioRoutes = new Hono();

// Account-level routes (static paths — must be before /:investorId routes)

portfolioRoutes.get("/account/margins", async (c) => {
  const data = await fetchAvailableCash();
  if (!data) {
    return c.json(errorResponse("NOT_AVAILABLE", "Zerodha not connected or not authenticated"), 503);
  }
  return c.json(successResponse(data));
});

// Instrument historical data (uses Zerodha get_historical_data)
portfolioRoutes.get("/instruments/:token/history", async (c) => {
  const token = c.req.param("token");
  const from = c.req.query("from") ?? new Date(Date.now() - 365 * 24 * 60 * 60 * 1000).toISOString().split("T")[0];
  const to = c.req.query("to") ?? new Date().toISOString().split("T")[0];
  const interval = c.req.query("interval") ?? "day";

  if (!zerodhaService.isAuthenticated()) {
    return c.json(errorResponse("NOT_AVAILABLE", "Zerodha not connected or not authenticated"), 503);
  }

  try {
    const raw = await zerodhaService.getHistoricalData(token, from, to, interval);
    // Zerodha returns: [[date, open, high, low, close, volume], ...]
    const candles = (raw as any[]).map((c: any) => {
      if (Array.isArray(c)) {
        return { date: c[0], open: c[1], high: c[2], low: c[3], close: c[4], volume: c[5] };
      }
      return { date: c.date, open: c.open, high: c.high, low: c.low, close: c.close, volume: c.volume };
    });
    return c.json(successResponse(candles));
  } catch (err) {
    logger.error({ err, token }, "Failed to fetch instrument history");
    return c.json(errorResponse("HISTORY_FAILED", "Failed to fetch instrument history"), 500);
  }
});

// Sync portfolio (pull from MCP servers and create snapshot)
portfolioRoutes.post("/:investorId/sync", async (c) => {
  const investorId = c.req.param("investorId");

  try {
    logger.info({ investorId }, "Starting portfolio sync");

    const unifiedHoldings = await fetchUnifiedHoldings();

    if (unifiedHoldings.length === 0) {
      return c.json(
        successResponse({
          message: "No holdings found from connected brokers. Ensure at least one broker is connected.",
          investorId,
          holdingsCount: 0,
        }),
      );
    }

    const snapshot = await createSnapshot(investorId, unifiedHoldings);

    return c.json(
      successResponse({
        snapshotId: snapshot.id,
        totalValue: snapshot.totalValue,
        totalInvested: snapshot.totalInvested,
        totalPnl: snapshot.totalPnl,
        holdingsCount: unifiedHoldings.length,
        syncedAt: snapshot.snapshotDate,
      }),
    );
  } catch (err) {
    logger.error({ err, investorId }, "Portfolio sync failed");
    return c.json(
      errorResponse("SYNC_FAILED", "Portfolio sync failed. Check broker connections."),
      500,
    );
  }
});

// Refresh LTP prices (lightweight — no full sync)
portfolioRoutes.post("/:investorId/ltp-refresh", async (c) => {
  const investorId = c.req.param("investorId");

  try {
    const latestSnapshot = await db.query.portfolioSnapshots.findFirst({
      where: eq(portfolioSnapshots.investorId, investorId),
      orderBy: [desc(portfolioSnapshots.snapshotDate)],
    });

    if (!latestSnapshot) {
      return c.json(errorResponse("NO_SNAPSHOT", "No portfolio snapshot found. Run sync first."), 404);
    }

    const result = await refreshLtpPrices(investorId, latestSnapshot.id);
    return c.json(successResponse(result));
  } catch (err) {
    logger.error({ err, investorId }, "LTP refresh failed");
    return c.json(
      errorResponse("LTP_REFRESH_FAILED", "Failed to refresh prices. Check Zerodha connection."),
      500,
    );
  }
});

// Get current portfolio (latest snapshot + holdings)
portfolioRoutes.get("/:investorId/current", async (c) => {
  const investorId = c.req.param("investorId");

  const latestSnapshot = await db.query.portfolioSnapshots.findFirst({
    where: eq(portfolioSnapshots.investorId, investorId),
    orderBy: [desc(portfolioSnapshots.snapshotDate)],
  });

  if (!latestSnapshot) {
    return c.json(errorResponse("NO_SNAPSHOT", "No portfolio snapshot found. Run sync first."), 404);
  }

  const snapshotHoldings = await db.query.holdings.findMany({
    where: eq(holdings.snapshotId, latestSnapshot.id),
  });

  return c.json(
    successResponse({
      snapshot: latestSnapshot,
      holdings: snapshotHoldings,
    }),
  );
});

// Get holdings list from latest snapshot
portfolioRoutes.get("/:investorId/holdings", async (c) => {
  const investorId = c.req.param("investorId");

  const latestSnapshot = await db.query.portfolioSnapshots.findFirst({
    where: eq(portfolioSnapshots.investorId, investorId),
    orderBy: [desc(portfolioSnapshots.snapshotDate)],
  });

  if (!latestSnapshot) {
    return c.json(successResponse([]));
  }

  const snapshotHoldings = await db.query.holdings.findMany({
    where: eq(holdings.snapshotId, latestSnapshot.id),
  });

  return c.json(successResponse(snapshotHoldings));
});

// Get drift analysis (actual vs target)
portfolioRoutes.get("/:investorId/drift", async (c) => {
  const investorId = c.req.param("investorId");

  const latestSnapshot = await db.query.portfolioSnapshots.findFirst({
    where: eq(portfolioSnapshots.investorId, investorId),
    orderBy: [desc(portfolioSnapshots.snapshotDate)],
  });

  if (!latestSnapshot) {
    return c.json(errorResponse("NO_SNAPSHOT", "No portfolio snapshot found."), 404);
  }

  const targets = await db.query.targetAllocations.findMany({
    where: eq(targetAllocations.investorId, investorId),
  });

  const allocation = latestSnapshot.allocationBreakdown as Record<
    string,
    { value: number; pct: number }
  >;

  const driftReport = targets.map((target) => {
    const actual = allocation[target.assetClass];
    const actualPct = actual?.pct ?? 0;
    const driftPct = actualPct - target.targetPct;

    return {
      assetClass: target.assetClass,
      targetPct: target.targetPct,
      actualPct,
      driftPct: Math.round(driftPct * 100) / 100,
      isOverweight: driftPct > 0,
      isCritical: Math.abs(driftPct) >= target.criticalDriftPct,
    };
  });

  return c.json(successResponse(driftReport));
});

// Goal progress tracker
portfolioRoutes.get("/:investorId/goals", async (c) => {
  const investorId = c.req.param("investorId");

  const investor = await db.query.investors.findFirst({
    where: eq(investors.id, investorId),
  });
  if (!investor) {
    return c.json(errorResponse("NOT_FOUND", "Investor not found"), 404);
  }

  const latestSnapshot = await db.query.portfolioSnapshots.findFirst({
    where: eq(portfolioSnapshots.investorId, investorId),
    orderBy: [desc(portfolioSnapshots.snapshotDate)],
  });

  const profile = investor.profileConfig as InvestorProfile;
  const goals = profile.goals ?? [];
  const monthlySurplus = profile.savings?.monthlySurplus ?? 0;

  // Compute CAGR from snapshot history if sufficient data
  let portfolioCAGR: number | null = null;
  const allSnapshots = await db
    .select({
      date: portfolioSnapshots.snapshotDate,
      totalInvested: portfolioSnapshots.totalInvested,
      totalValue: portfolioSnapshots.totalValue,
    })
    .from(portfolioSnapshots)
    .where(eq(portfolioSnapshots.investorId, investorId))
    .orderBy(asc(portfolioSnapshots.snapshotDate));

  if (allSnapshots.length >= 2) {
    const first = allSnapshots[0];
    const last = allSnapshots[allSnapshots.length - 1];
    const daysDiff = (new Date(last.date).getTime() - new Date(first.date).getTime()) / (1000 * 60 * 60 * 24);
    if (daysDiff >= 30 && first.totalInvested > 0) {
      portfolioCAGR = computeCagr(first.totalInvested, last.totalValue, daysDiff / 365.25);
    }
  }

  const progress = computeGoalProgress(
    goals,
    latestSnapshot?.totalValue ?? 0,
    monthlySurplus,
    portfolioCAGR,
  );

  return c.json(
    successResponse({
      goals: progress,
      assumedGrowthRate: portfolioCAGR ?? 0.12,
      portfolioValue: latestSnapshot?.totalValue ?? 0,
    }),
  );
});

// Get latest rebalance recommendation
portfolioRoutes.get("/:investorId/rebalance", async (c) => {
  const investorId = c.req.param("investorId");
  const result = await getLatestRebalanceRec(investorId);
  return c.json(successResponse(result));
});

// Trigger rebalance recommendation generation
portfolioRoutes.post("/:investorId/rebalance", async (c) => {
  const investorId = c.req.param("investorId");
  try {
    const result = await startRebalanceGeneration(investorId);
    return c.json(successResponse(result));
  } catch (err: any) {
    logger.error({ err, investorId }, "Rebalance generation failed");
    return c.json(
      errorResponse("REBALANCE_FAILED", err.message ?? "Failed to generate recommendation"),
      500,
    );
  }
});
