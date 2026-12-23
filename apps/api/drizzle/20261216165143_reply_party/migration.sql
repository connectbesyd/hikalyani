ALTER TABLE "replies" ADD COLUMN "adults" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "replies" ADD COLUMN "children" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
UPDATE "replies" SET "adults" = 0 WHERE "attending" = false;
