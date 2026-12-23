CREATE TABLE "partner_photos" (
	"id" uuid PRIMARY KEY,
	"profile_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"width" integer NOT NULL,
	"height" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "partner_profiles" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"owner_id" uuid NOT NULL UNIQUE,
	"slug" text NOT NULL UNIQUE,
	"status" text DEFAULT 'draft' NOT NULL,
	"studio_name" text NOT NULL,
	"owner_name" text,
	"phone" text,
	"district" text,
	"areas" text,
	"services" jsonb DEFAULT '[]' NOT NULL,
	"about" text,
	"packages" jsonb DEFAULT '[]' NOT NULL,
	"videos" jsonb DEFAULT '[]' NOT NULL,
	"instagram" text,
	"website" text,
	"live_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "partner_photos_profile_idx" ON "partner_photos" ("profile_id","kind","sort_order");--> statement-breakpoint
ALTER TABLE "partner_photos" ADD CONSTRAINT "partner_photos_profile_id_partner_profiles_id_fkey" FOREIGN KEY ("profile_id") REFERENCES "partner_profiles"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "partner_profiles" ADD CONSTRAINT "partner_profiles_owner_id_users_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE CASCADE;