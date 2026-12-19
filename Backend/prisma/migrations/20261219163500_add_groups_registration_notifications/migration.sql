-- CreateEnum
CREATE TYPE "RegistrationStatus" AS ENUM ('REGISTERED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "NotificationType" AS ENUM ('EXAM_PRE_REGISTERED', 'EXAM_REGISTRATION_CANCELLED', 'EXAM_ANNOUNCEMENT', 'SYSTEM');

-- AlterTable
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "fieldId" INTEGER,
ADD COLUMN IF NOT EXISTS "specialty" TEXT;

-- AlterTable
ALTER TABLE "Question" ADD COLUMN IF NOT EXISTS "groupId" INTEGER;

-- AlterTable
ALTER TABLE "Exam" ADD COLUMN IF NOT EXISTS "examDate" TIMESTAMP(3),
ADD COLUMN IF NOT EXISTS "examDateLabelEn" TEXT,
ADD COLUMN IF NOT EXISTS "examDateLabelFa" TEXT,
ADD COLUMN IF NOT EXISTS "preRegistrationOpen" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN IF NOT EXISTS "questionGroupId" INTEGER,
ADD COLUMN IF NOT EXISTS "registrationDeadline" TIMESTAMP(3);

-- CreateTable
CREATE TABLE IF NOT EXISTS "QuestionGroup" (
    "id" SERIAL NOT NULL,
    "slug" TEXT NOT NULL,
    "fieldId" INTEGER NOT NULL,
    "createdById" INTEGER,
    "titleFa" TEXT NOT NULL,
    "titleEn" TEXT NOT NULL,
    "descriptionFa" TEXT,
    "descriptionEn" TEXT,
    "year" INTEGER NOT NULL,
    "examDateLabelFa" TEXT,
    "examDateLabelEn" TEXT,
    "examDate" TIMESTAMP(3),
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "QuestionGroup_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "ExamRegistration" (
    "id" SERIAL NOT NULL,
    "examId" INTEGER NOT NULL,
    "userId" INTEGER NOT NULL,
    "fieldId" INTEGER,
    "specialty" TEXT,
    "status" "RegistrationStatus" NOT NULL DEFAULT 'REGISTERED',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ExamRegistration_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "Notification" (
    "id" SERIAL NOT NULL,
    "userId" INTEGER NOT NULL,
    "type" "NotificationType" NOT NULL DEFAULT 'SYSTEM',
    "titleFa" TEXT NOT NULL,
    "titleEn" TEXT NOT NULL,
    "bodyFa" TEXT NOT NULL,
    "bodyEn" TEXT NOT NULL,
    "link" TEXT,
    "isRead" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Notification_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "QuestionGroup_slug_key" ON "QuestionGroup"("slug");
CREATE INDEX IF NOT EXISTS "QuestionGroup_fieldId_year_idx" ON "QuestionGroup"("fieldId", "year");
CREATE INDEX IF NOT EXISTS "Question_groupId_idx" ON "Question"("groupId");
CREATE UNIQUE INDEX IF NOT EXISTS "ExamRegistration_examId_userId_key" ON "ExamRegistration"("examId", "userId");
CREATE INDEX IF NOT EXISTS "ExamRegistration_userId_status_idx" ON "ExamRegistration"("userId", "status");
CREATE INDEX IF NOT EXISTS "Notification_userId_isRead_createdAt_idx" ON "Notification"("userId", "isRead", "createdAt");

-- AddForeignKey
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'User_fieldId_fkey') THEN
    ALTER TABLE "User" ADD CONSTRAINT "User_fieldId_fkey" FOREIGN KEY ("fieldId") REFERENCES "Field"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'QuestionGroup_fieldId_fkey') THEN
    ALTER TABLE "QuestionGroup" ADD CONSTRAINT "QuestionGroup_fieldId_fkey" FOREIGN KEY ("fieldId") REFERENCES "Field"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'QuestionGroup_createdById_fkey') THEN
    ALTER TABLE "QuestionGroup" ADD CONSTRAINT "QuestionGroup_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Question_groupId_fkey') THEN
    ALTER TABLE "Question" ADD CONSTRAINT "Question_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "QuestionGroup"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Exam_questionGroupId_fkey') THEN
    ALTER TABLE "Exam" ADD CONSTRAINT "Exam_questionGroupId_fkey" FOREIGN KEY ("questionGroupId") REFERENCES "QuestionGroup"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ExamRegistration_examId_fkey') THEN
    ALTER TABLE "ExamRegistration" ADD CONSTRAINT "ExamRegistration_examId_fkey" FOREIGN KEY ("examId") REFERENCES "Exam"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ExamRegistration_userId_fkey') THEN
    ALTER TABLE "ExamRegistration" ADD CONSTRAINT "ExamRegistration_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ExamRegistration_fieldId_fkey') THEN
    ALTER TABLE "ExamRegistration" ADD CONSTRAINT "ExamRegistration_fieldId_fkey" FOREIGN KEY ("fieldId") REFERENCES "Field"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Notification_userId_fkey') THEN
    ALTER TABLE "Notification" ADD CONSTRAINT "Notification_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;
