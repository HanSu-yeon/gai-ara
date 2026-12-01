CREATE TABLE "challenge_members" (
	"challenge_id" uuid NOT NULL,
	"account_hash" text NOT NULL,
	"joined_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ig_accounts" (
	"hash" text PRIMARY KEY NOT NULL,
	"status" text NOT NULL,
	"checked_at" timestamp with time zone DEFAULT now() NOT NULL,
	"scraped_at" timestamp with time zone,
	"mutual_count" integer
);
--> statement-breakpoint
CREATE TABLE "ig_mutuals" (
	"owner_hash" text NOT NULL,
	"mutual_hash" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "scrape_jobs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"account_hash" text NOT NULL,
	"challenge_id" uuid,
	"role" text NOT NULL,
	"status" text DEFAULT 'starting' NOT NULL,
	"cost_micro_usd" integer NOT NULL,
	"requester_ip_hash" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "target_challenges" ALTER COLUMN "creator_participant_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "target_challenges" ADD COLUMN "result_distance" integer;--> statement-breakpoint
ALTER TABLE "target_challenges" ADD COLUMN "result_computed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "challenge_members" ADD CONSTRAINT "challenge_members_challenge_id_target_challenges_id_fk" FOREIGN KEY ("challenge_id") REFERENCES "public"."target_challenges"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scrape_jobs" ADD CONSTRAINT "scrape_jobs_challenge_id_target_challenges_id_fk" FOREIGN KEY ("challenge_id") REFERENCES "public"."target_challenges"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "challenge_members_challenge_account_key" ON "challenge_members" USING btree ("challenge_id","account_hash");--> statement-breakpoint
CREATE UNIQUE INDEX "ig_mutuals_owner_mutual_key" ON "ig_mutuals" USING btree ("owner_hash","mutual_hash");--> statement-breakpoint
CREATE INDEX "ig_mutuals_mutual_idx" ON "ig_mutuals" USING btree ("mutual_hash");--> statement-breakpoint
CREATE INDEX "scrape_jobs_challenge_idx" ON "scrape_jobs" USING btree ("challenge_id");--> statement-breakpoint
CREATE INDEX "scrape_jobs_created_idx" ON "scrape_jobs" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "scrape_jobs_account_idx" ON "scrape_jobs" USING btree ("account_hash");--> statement-breakpoint
CREATE INDEX "scrape_jobs_ip_idx" ON "scrape_jobs" USING btree ("requester_ip_hash","created_at");