import { pgTable, uuid, jsonb, timestamp, text } from "drizzle-orm/pg-core";

export const investorInsights = pgTable("investor_insights", {
  id: uuid("id").defaultRandom().primaryKey(),
  investorId: uuid("investor_id").notNull(),
  insights: jsonb("insights").notNull(),
  status: text("status").notNull().default("pending"), // pending | generating | ready | failed
  error: text("error"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  completedAt: timestamp("completed_at", { withTimezone: true }),
});
