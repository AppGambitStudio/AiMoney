CREATE TABLE "rebalance_recommendations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"investor_id" uuid NOT NULL,
	"actions" jsonb NOT NULL,
	"llm_advice" jsonb,
	"status" text DEFAULT 'pending' NOT NULL,
	"error" text,
	"monthly_surplus" real,
	"snapshot_date" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"completed_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "rebalance_recommendations" ADD CONSTRAINT "rebalance_recommendations_investor_id_investors_id_fk" FOREIGN KEY ("investor_id") REFERENCES "public"."investors"("id") ON DELETE no action ON UPDATE no action;