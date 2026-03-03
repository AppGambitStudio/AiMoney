import { pgTable, uuid, text, real, timestamp, index } from "drizzle-orm/pg-core";
import { investors } from "./investors";
import { portfolioSnapshots } from "./snapshots";

export const holdings = pgTable(
  "holdings",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    investorId: uuid("investor_id")
      .references(() => investors.id)
      .notNull(),
    snapshotId: uuid("snapshot_id")
      .references(() => portfolioSnapshots.id)
      .notNull(),
    broker: text("broker").notNull(),
    instrumentToken: text("instrument_token"),
    exchange: text("exchange"),
    tradingSymbol: text("trading_symbol").notNull(),
    instrumentName: text("instrument_name").notNull(),
    assetClass: text("asset_class").notNull(),
    mfCategory: text("mf_category"),
    quantity: real("quantity").notNull(),
    avgPrice: real("avg_price").notNull(),
    currentPrice: real("current_price"),
    currentValue: real("current_value"),
    investedValue: real("invested_value").notNull(),
    pnl: real("pnl"),
    pnlPct: real("pnl_pct"),
    dayChange: real("day_change"),
    dayChangePct: real("day_change_pct"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("idx_holdings_investor_snapshot").on(table.investorId, table.snapshotId),
    index("idx_holdings_asset_class").on(table.assetClass),
  ],
);
