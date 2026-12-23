ALTER TABLE "replies" ADD COLUMN "edit_key" text;--> statement-breakpoint
CREATE UNIQUE INDEX "replies_event_edit_key_idx" ON "replies" ("event_id","edit_key") WHERE edit_key is not null;