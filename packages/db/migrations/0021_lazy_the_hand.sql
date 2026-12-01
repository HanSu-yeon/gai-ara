CREATE TABLE "ig_confirmed_mutuals" (
	"a_hash" text NOT NULL,
	"b_hash" text NOT NULL,
	"confirmed_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "ig_confirmed_mutuals_pair_key" ON "ig_confirmed_mutuals" USING btree ("a_hash","b_hash");--> statement-breakpoint
CREATE INDEX "ig_confirmed_mutuals_b_idx" ON "ig_confirmed_mutuals" USING btree ("b_hash");