DELETE FROM "invitations" WHERE "kind" = 'link';--> statement-breakpoint
DROP INDEX "invitations_event_id_idx";--> statement-breakpoint
ALTER TABLE "replies" DROP CONSTRAINT "replies_invitation_id_invitations_id_fkey";--> statement-breakpoint
ALTER TABLE "invitations" DROP CONSTRAINT "invitations_link_id_invitations_id_fkey";--> statement-breakpoint
DROP TABLE "invitation_functions";--> statement-breakpoint
ALTER TABLE "invitations" DROP CONSTRAINT "invitations_token_key";--> statement-breakpoint
DROP INDEX "replies_invitation_id_idx";--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "slug" text;--> statement-breakpoint
ALTER TABLE "invitations" DROP COLUMN "kind";--> statement-breakpoint
ALTER TABLE "invitations" DROP COLUMN "token";--> statement-breakpoint
ALTER TABLE "invitations" DROP COLUMN "all_functions";--> statement-breakpoint
ALTER TABLE "invitations" DROP COLUMN "link_id";--> statement-breakpoint
ALTER TABLE "replies" DROP COLUMN "invitation_id";--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_slug_key" UNIQUE("slug");--> statement-breakpoint
CREATE INDEX "invitations_event_id_idx" ON "invitations" ("event_id","created_at");