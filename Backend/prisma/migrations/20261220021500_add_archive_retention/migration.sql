-- AlterTable: Field
ALTER TABLE "Field"
  ADD COLUMN IF NOT EXISTS "archivedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "purgeAfter" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "archivedById" INTEGER;

-- AlterTable: QuestionGroup
ALTER TABLE "QuestionGroup"
  ADD COLUMN IF NOT EXISTS "archivedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "purgeAfter" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "archivedById" INTEGER;

-- AlterTable: Subject
ALTER TABLE "Subject"
  ADD COLUMN IF NOT EXISTS "archivedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "purgeAfter" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "archivedById" INTEGER;

-- AlterTable: Question
ALTER TABLE "Question"
  ADD COLUMN IF NOT EXISTS "archivedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "purgeAfter" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "archivedById" INTEGER;

-- Backfill any pre-existing archived questions with a 14-day retention window
UPDATE "Question"
SET "archivedAt" = COALESCE("archivedAt", "updatedAt", NOW()),
    "purgeAfter" = COALESCE("purgeAfter", COALESCE("updatedAt", NOW()) + INTERVAL '14 days')
WHERE "status" = 'ARCHIVED' AND "archivedAt" IS NULL;

-- CreateIndex
CREATE INDEX IF NOT EXISTS "Field_archivedAt_purgeAfter_idx" ON "Field"("archivedAt", "purgeAfter");
CREATE INDEX IF NOT EXISTS "QuestionGroup_archivedAt_purgeAfter_idx" ON "QuestionGroup"("archivedAt", "purgeAfter");
CREATE INDEX IF NOT EXISTS "Subject_archivedAt_purgeAfter_idx" ON "Subject"("archivedAt", "purgeAfter");
CREATE INDEX IF NOT EXISTS "Question_archivedAt_purgeAfter_idx" ON "Question"("archivedAt", "purgeAfter");

-- AddForeignKey
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Field_archivedById_fkey') THEN
    ALTER TABLE "Field"
      ADD CONSTRAINT "Field_archivedById_fkey"
      FOREIGN KEY ("archivedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'QuestionGroup_archivedById_fkey') THEN
    ALTER TABLE "QuestionGroup"
      ADD CONSTRAINT "QuestionGroup_archivedById_fkey"
      FOREIGN KEY ("archivedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Subject_archivedById_fkey') THEN
    ALTER TABLE "Subject"
      ADD CONSTRAINT "Subject_archivedById_fkey"
      FOREIGN KEY ("archivedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Question_archivedById_fkey') THEN
    ALTER TABLE "Question"
      ADD CONSTRAINT "Question_archivedById_fkey"
      FOREIGN KEY ("archivedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;
