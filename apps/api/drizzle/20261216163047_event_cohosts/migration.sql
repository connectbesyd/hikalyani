CREATE TABLE "event_cohosts" (
	"event_id" uuid,
	"email" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "event_cohosts_pkey" PRIMARY KEY("event_id","email")
);
--> statement-breakpoint
CREATE INDEX "event_cohosts_email_idx" ON "event_cohosts" ("email");--> statement-breakpoint
ALTER TABLE "event_cohosts" ADD CONSTRAINT "event_cohosts_event_id_events_id_fkey" FOREIGN KEY ("event_id") REFERENCES "events"("id") ON DELETE CASCADE;