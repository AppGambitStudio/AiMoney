import { pgTable, uuid, text, jsonb, timestamp, index, uniqueIndex } from "drizzle-orm/pg-core";

export const newsEvents = pgTable(
  "news_events",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    title: text("title").notNull(),
    source: text("source").notNull(),
    url: text("url"),
    publishedAt: timestamp("published_at", { withTimezone: true }).notNull(),
    category: text("category"),
    summary: text("summary"),
    sentiment: text("sentiment"),
    impactLevel: text("impact_level"),
    affectedAssets: jsonb("affected_assets"),
    decisionFactors: jsonb("decision_factors"),
    rawContent: text("raw_content"),
    analyzedAt: timestamp("analyzed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("idx_news_published_at").on(table.publishedAt),
    index("idx_news_impact_level").on(table.impactLevel),
    uniqueIndex("idx_news_url_unique").on(table.url),
  ],
);
