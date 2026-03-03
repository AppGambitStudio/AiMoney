CREATE TABLE "holdings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"investor_id" uuid NOT NULL,
	"snapshot_id" uuid NOT NULL,
	"broker" text NOT NULL,
	"instrument_token" text,
	"trading_symbol" text NOT NULL,
	"instrument_name" text NOT NULL,
	"asset_class" text NOT NULL,
	"mf_category" text,
	"quantity" real NOT NULL,
	"avg_price" real NOT NULL,
	"current_price" real,
	"current_value" real,
	"invested_value" real NOT NULL,
	"pnl" real,
	"pnl_pct" real,
	"day_change" real,
	"day_change_pct" real,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "investors" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"email" text,
	"profile_config" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "investors_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "news_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"title" text NOT NULL,
	"source" text NOT NULL,
	"url" text,
	"published_at" timestamp with time zone NOT NULL,
	"category" text,
	"summary" text,
	"sentiment" text,
	"impact_level" text,
	"affected_assets" jsonb,
	"decision_factors" jsonb,
	"raw_content" text,
	"analyzed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "portfolio_snapshots" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"investor_id" uuid NOT NULL,
	"snapshot_date" timestamp with time zone NOT NULL,
	"total_value" real NOT NULL,
	"total_invested" real NOT NULL,
	"total_pnl" real NOT NULL,
	"total_pnl_pct" real NOT NULL,
	"day_change" real,
	"day_change_pct" real,
	"allocation_breakdown" jsonb NOT NULL,
	"drift_report" jsonb,
	"xirr" real,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "target_allocations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"investor_id" uuid NOT NULL,
	"asset_class" text NOT NULL,
	"sub_category" text,
	"target_pct" real NOT NULL,
	"critical_drift_pct" real DEFAULT 10 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "holdings" ADD CONSTRAINT "holdings_investor_id_investors_id_fk" FOREIGN KEY ("investor_id") REFERENCES "public"."investors"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "holdings" ADD CONSTRAINT "holdings_snapshot_id_portfolio_snapshots_id_fk" FOREIGN KEY ("snapshot_id") REFERENCES "public"."portfolio_snapshots"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "portfolio_snapshots" ADD CONSTRAINT "portfolio_snapshots_investor_id_investors_id_fk" FOREIGN KEY ("investor_id") REFERENCES "public"."investors"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "target_allocations" ADD CONSTRAINT "target_allocations_investor_id_investors_id_fk" FOREIGN KEY ("investor_id") REFERENCES "public"."investors"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_holdings_investor_snapshot" ON "holdings" USING btree ("investor_id","snapshot_id");--> statement-breakpoint
CREATE INDEX "idx_holdings_asset_class" ON "holdings" USING btree ("asset_class");--> statement-breakpoint
CREATE INDEX "idx_news_published_at" ON "news_events" USING btree ("published_at");--> statement-breakpoint
CREATE INDEX "idx_news_impact_level" ON "news_events" USING btree ("impact_level");--> statement-breakpoint
CREATE INDEX "idx_snapshots_investor_date" ON "portfolio_snapshots" USING btree ("investor_id","snapshot_date");