import { z } from "zod";

export const unifiedHoldingSchema = z.object({
  broker: z.enum(["zerodha", "groww"]),
  instrumentToken: z.string().optional(),
  tradingSymbol: z.string(),
  instrumentName: z.string(),
  assetClass: z.enum(["mutual_fund", "value_stock", "gold", "silver"]),
  mfCategory: z
    .enum([
      "large_cap",
      "mid_cap",
      "small_cap",
      "flexi_cap",
      "index_fund",
      "elss",
      "debt",
      "liquid",
      "hybrid",
      "gold_fund",
      "other",
    ])
    .optional(),
  quantity: z.number(),
  avgPrice: z.number(),
  currentPrice: z.number().optional(),
  currentValue: z.number().optional(),
  investedValue: z.number(),
  pnl: z.number().optional(),
  pnlPct: z.number().optional(),
  dayChange: z.number().optional(),
  dayChangePct: z.number().optional(),
});

export const portfolioSnapshotSchema = z.object({
  id: z.string().uuid(),
  investorId: z.string().uuid(),
  snapshotDate: z.string().datetime(),
  totalValue: z.number(),
  totalInvested: z.number(),
  totalPnl: z.number(),
  totalPnlPct: z.number(),
  dayChange: z.number().optional(),
  dayChangePct: z.number().optional(),
  allocationBreakdown: z.record(
    z.object({
      value: z.number(),
      pct: z.number(),
      holdingCount: z.number(),
    }),
  ),
  driftReport: z
    .record(
      z.object({
        targetPct: z.number(),
        actualPct: z.number(),
        driftPct: z.number(),
        isOverweight: z.boolean(),
        isCritical: z.boolean(),
      }),
    )
    .optional(),
  xirr: z.number().optional(),
});

export type UnifiedHoldingInput = z.infer<typeof unifiedHoldingSchema>;
export type PortfolioSnapshotData = z.infer<typeof portfolioSnapshotSchema>;
