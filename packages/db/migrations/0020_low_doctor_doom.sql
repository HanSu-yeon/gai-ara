CREATE TABLE "ig_following" (
	"owner_hash" text NOT NULL,
	"followee_hash" text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "ig_following_owner_followee_key" ON "ig_following" USING btree ("owner_hash","followee_hash");--> statement-breakpoint
CREATE INDEX "ig_following_followee_idx" ON "ig_following" USING btree ("followee_hash");