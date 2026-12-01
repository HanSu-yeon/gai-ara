DROP INDEX "target_challenges_target_hash_key";--> statement-breakpoint
-- 기존 챌린지는 이미 공개 목록에 올라 있으므로 public으로 채우고, 새 챌린지 기본값만 private로 둔다.
ALTER TABLE "target_challenges" ADD COLUMN "visibility" text DEFAULT 'public' NOT NULL;--> statement-breakpoint
ALTER TABLE "target_challenges" ALTER COLUMN "visibility" SET DEFAULT 'private';--> statement-breakpoint
CREATE UNIQUE INDEX "target_challenges_target_hash_key" ON "target_challenges" USING btree ("target_instagram_username_hash") WHERE visibility = 'public';