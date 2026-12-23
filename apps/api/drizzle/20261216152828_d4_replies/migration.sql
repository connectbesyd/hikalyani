CREATE TABLE "replies" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"event_id" uuid NOT NULL,
	"invitation_id" uuid,
	"name" text NOT NULL,
	"attending" boolean NOT NULL,
	"meal" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "replies_event_id_idx" ON "replies" ("event_id","created_at");--> statement-breakpoint
CREATE INDEX "replies_invitation_id_idx" ON "replies" ("invitation_id");--> statement-breakpoint
ALTER TABLE "replies" ADD CONSTRAINT "replies_event_id_events_id_fkey" FOREIGN KEY ("event_id") REFERENCES "events"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "replies" ADD CONSTRAINT "replies_invitation_id_invitations_id_fkey" FOREIGN KEY ("invitation_id") REFERENCES "invitations"("id") ON DELETE SET NULL;