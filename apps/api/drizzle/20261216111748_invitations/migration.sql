CREATE TABLE "invitation_functions" (
	"invitation_id" uuid,
	"function_id" uuid,
	CONSTRAINT "invitation_functions_pkey" PRIMARY KEY("invitation_id","function_id")
);
--> statement-breakpoint
CREATE TABLE "invitations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"event_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"token" text NOT NULL UNIQUE,
	"name" text NOT NULL,
	"message" text,
	"all_functions" boolean DEFAULT true NOT NULL,
	"guest_group" text,
	"phone" text,
	"people" integer,
	"notes" text,
	"invited_at" timestamp with time zone,
	"invited_via" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "invitation_functions_function_idx" ON "invitation_functions" ("function_id");--> statement-breakpoint
CREATE INDEX "invitations_event_id_idx" ON "invitations" ("event_id","kind","created_at");--> statement-breakpoint
ALTER TABLE "invitation_functions" ADD CONSTRAINT "invitation_functions_invitation_id_invitations_id_fkey" FOREIGN KEY ("invitation_id") REFERENCES "invitations"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "invitation_functions" ADD CONSTRAINT "invitation_functions_function_id_event_functions_id_fkey" FOREIGN KEY ("function_id") REFERENCES "event_functions"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "invitations" ADD CONSTRAINT "invitations_event_id_events_id_fkey" FOREIGN KEY ("event_id") REFERENCES "events"("id") ON DELETE CASCADE;