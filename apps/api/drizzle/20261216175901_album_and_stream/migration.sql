ALTER TABLE "events" ADD COLUMN "album_url" text;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "show_album" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "stream_url" text;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "stream_starts_at" timestamp with time zone;