-- Birthdays, anniversaries, Choroonu, Noolukettu and remembrance are no longer
-- separate types: drafts of those types become "Other" (their names are kept).
UPDATE "events" SET "type" = 'other'
WHERE "type" IN ('birthday', 'milestone_birthday', 'anniversary', 'choroonu', 'noolukettu', 'remembrance');
