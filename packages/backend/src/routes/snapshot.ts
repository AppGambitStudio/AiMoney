import { Hono } from "hono";
import { eq, desc, asc, and, gte } from "drizzle-orm";
import { db } from "../config/database.js";
import { portfolioSnapshots, holdings } from "../db/schema/index.js";
import { successResponse, errorResponse } from "@aimoney/shared";
import type { HistoryRange } from "@aimoney/shared";

export const snapshotRoutes = new Hono();

// Chart-optimized snapshot history
snapshotRoutes.get("/:investorId/history", async (c) => {
  const investorId = c.req.param("investorId");
  const range = (c.req.query("range") ?? "1y") as HistoryRange;

  const now = new Date();
  const cutoffs: Record<string, Date | null> = {
    "1m": new Date(now.getFullYear(), now.getMonth() - 1, now.getDate()),
    "3m": new Date(now.getFullYear(), now.getMonth() - 3, now.getDate()),
    "6m": new Date(now.getFullYear(), now.getMonth() - 6, now.getDate()),
    "1y": new Date(now.getFullYear() - 1, now.getMonth(), now.getDate()),
    all: null,
  };
  const cutoffDate = cutoffs[range] ?? cutoffs["1y"];

  const conditions = cutoffDate
    ? and(eq(portfolioSnapshots.investorId, investorId), gte(portfolioSnapshots.snapshotDate, cutoffDate))
    : eq(portfolioSnapshots.investorId, investorId);

  const points = await db
    .select({
      date: portfolioSnapshots.snapshotDate,
      totalValue: portfolioSnapshots.totalValue,
      totalInvested: portfolioSnapshots.totalInvested,
      totalPnl: portfolioSnapshots.totalPnl,
      totalPnlPct: portfolioSnapshots.totalPnlPct,
      dayChange: portfolioSnapshots.dayChange,
      xirr: portfolioSnapshots.xirr,
    })
    .from(portfolioSnapshots)
    .where(conditions)
    .orderBy(asc(portfolioSnapshots.snapshotDate));

  return c.json(successResponse(points));
});

// List snapshots (paginated)
snapshotRoutes.get("/:investorId", async (c) => {
  const investorId = c.req.param("investorId");
  const page = Number(c.req.query("page") ?? "1");
  const limit = Number(c.req.query("limit") ?? "20");
  const offset = (page - 1) * limit;

  const snapshots = await db.query.portfolioSnapshots.findMany({
    where: eq(portfolioSnapshots.investorId, investorId),
    orderBy: [desc(portfolioSnapshots.snapshotDate)],
    limit,
    offset,
  });

  return c.json(
    successResponse(snapshots, {
      timestamp: new Date().toISOString(),
      page,
    }),
  );
});

// Get specific snapshot detail
snapshotRoutes.get("/:investorId/:snapshotId", async (c) => {
  const snapshotId = c.req.param("snapshotId");

  const snapshot = await db.query.portfolioSnapshots.findFirst({
    where: eq(portfolioSnapshots.id, snapshotId),
  });

  if (!snapshot) {
    return c.json(errorResponse("NOT_FOUND", "Snapshot not found"), 404);
  }

  const snapshotHoldings = await db.query.holdings.findMany({
    where: eq(holdings.snapshotId, snapshotId),
  });

  return c.json(
    successResponse({
      snapshot,
      holdings: snapshotHoldings,
    }),
  );
});
