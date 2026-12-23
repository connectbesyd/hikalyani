CREATE TABLE "oidc_states" (
	"state" text PRIMARY KEY,
	"data" jsonb NOT NULL,
	"expires_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE INDEX "oidc_states_expires_idx" ON "oidc_states" ("expires_at");