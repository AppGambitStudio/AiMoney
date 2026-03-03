import { pgTable, uuid, real, jsonb, timestamp, index } from "drizzle-orm/pg-core";
import { investors } from "./investors";

export const portfolioSnapshots = pgTable(
  "portfolio_snapshots",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    investorId: uuid("investor_id")
      .references(() => investors.id)
      .notNull(),
    snapshotDate: timestamp("snapshot_date", { withTimezone: true }).notNull(),
    totalValue: real("total_value").notNull(),
    totalInvested: real("total_invested").notNull(),
    totalPnl: real("total_pnl").notNull(),
    totalPnlPct: real("total_pnl_pct").notNull(),
    dayChange: real("day_change"),
    dayChangePct: real("day_change_pct"),
    allocationBreakdown: jsonb("allocation_breakdown").notNull(),
    driftReport: jsonb("drift_report"),
    xirr: real("xirr"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("idx_snapshots_investor_date").on(table.investorId, table.snapshotDate)],
);
