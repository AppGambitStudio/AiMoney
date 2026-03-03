import { pgTable, uuid, text, real, timestamp } from "drizzle-orm/pg-core";
import { investors } from "./investors";

export const targetAllocations = pgTable("target_allocations", {
  id: uuid("id").defaultRandom().primaryKey(),
  investorId: uuid("investor_id")
    .references(() => investors.id)
    .notNull(),
  assetClass: text("asset_class").notNull(),
  subCategory: text("sub_category"),
  targetPct: real("target_pct").notNull(),
  criticalDriftPct: real("critical_drift_pct").notNull().default(10.0),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});
