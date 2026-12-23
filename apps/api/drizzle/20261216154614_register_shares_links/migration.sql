ALTER TABLE "invitations" ADD COLUMN "link_id" uuid;--> statement-breakpoint
ALTER TABLE "invitations" ALTER COLUMN "token" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "invitations" ADD CONSTRAINT "invitations_link_id_invitations_id_fkey" FOREIGN KEY ("link_id") REFERENCES "invitations"("id") ON DELETE SET NULL;--> statement-breakpoint
-- Guests no longer have their own link or function list: the host shares an invite link with them.
UPDATE "invitations" SET "token" = NULL WHERE "kind" = 'guest';
--> statement-breakpoint
DELETE FROM "invitation_functions" WHERE "invitation_id" IN (SELECT "id" FROM "invitations" WHERE "kind" = 'guest');
--> statement-breakpoint
-- Their replies stay, now without a link.
UPDATE "replies" SET "invitation_id" = NULL WHERE "invitation_id" IN (SELECT "id" FROM "invitations" WHERE "kind" = 'guest');
