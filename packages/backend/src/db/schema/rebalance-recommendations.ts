import { pgTable, uuid, jsonb, timestamp, text, real } from "drizzle-orm/pg-core";
import { investors } from "./investors";

export const rebalanceRecommendations = pgTable("rebalance_recommendations", {
  id: uuid("id").defaultRandom().primaryKey(),
  investorId: uuid("investor_id")
    .references(() => investors.id)
    .notNull(),
  actions: jsonb("actions").notNull(),
  llmAdvice: jsonb("llm_advice"),
  status: text("status").notNull().default("pending"),
  error: text("error"),
  monthlySurplus: real("monthly_surplus"),
  snapshotDate: timestamp("snapshot_date", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  completedAt: timestamp("completed_at", { withTimezone: true }),
});
