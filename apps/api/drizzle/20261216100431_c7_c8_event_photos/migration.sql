CREATE TABLE "event_photos" (
	"id" uuid PRIMARY KEY,
	"event_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"width" integer NOT NULL,
	"height" integer NOT NULL,
	"focal_x" real DEFAULT 0.5 NOT NULL,
	"focal_y" real DEFAULT 0.5 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "event_photos_event_id_idx" ON "event_photos" ("event_id","kind","sort_order");--> statement-breakpoint
CREATE UNIQUE INDEX "event_photos_one_hero_idx" ON "event_photos" ("event_id") WHERE kind = 'hero';--> statement-breakpoint
ALTER TABLE "event_photos" ADD CONSTRAINT "event_photos_event_id_events_id_fkey" FOREIGN KEY ("event_id") REFERENCES "events"("id") ON DELETE CASCADE;