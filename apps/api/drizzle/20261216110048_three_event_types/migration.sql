-- The picker now offers Wedding, Housewarming and Other. Reception, betrothal
-- and haldi are functions of a wedding; everything else is "Other".
UPDATE "events" SET "type" = 'wedding'
WHERE "type" IN ('reception', 'betrothal', 'haldi_mehendi');
--> statement-breakpoint
UPDATE "events" SET "type" = 'other'
WHERE "type" NOT IN ('wedding', 'housewarming', 'other');
