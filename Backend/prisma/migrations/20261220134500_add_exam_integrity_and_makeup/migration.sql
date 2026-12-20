-- CreateEnum
CREATE TYPE "ExamAssemblyMode" AS ENUM ('FIXED', 'DYNAMIC_POOL');

-- CreateEnum
CREATE TYPE "MakeupStatus" AS ENUM ('GRANTED', 'USED', 'EXPIRED', 'REVOKED');

-- AlterEnum
ALTER TYPE "NotificationType" ADD VALUE 'EXAM_MAKEUP_GRANTED';
ALTER TYPE "NotificationType" ADD VALUE 'EXAM_REQUEST_DECIDED';

-- AlterTable
ALTER TABLE "Exam" ADD COLUMN     "assemblyMode" "ExamAssemblyMode" NOT NULL DEFAULT 'FIXED',
ADD COLUMN     "closesAt" TIMESTAMP(3),
ADD COLUMN     "expectedCandidates" INTEGER NOT NULL DEFAULT 10,
ADD COLUMN     "makeupGroupId" INTEGER,
ADD COLUMN     "maxAttempts" INTEGER,
ADD COLUMN     "mcqCount" INTEGER,
ADD COLUMN     "minutesPerMcq" DOUBLE PRECISION NOT NULL DEFAULT 1.5,
ADD COLUMN     "minutesPerShortAnswer" DOUBLE PRECISION NOT NULL DEFAULT 5,
ADD COLUMN     "opensAt" TIMESTAMP(3),
ADD COLUMN     "questionsPerCandidate" INTEGER NOT NULL DEFAULT 10,
ADD COLUMN     "resultsReleaseAt" TIMESTAMP(3),
ADD COLUMN     "shortAnswerCount" INTEGER,
ADD COLUMN     "showAnswersAfterClose" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "shuffleOptions" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "shuffleQuestions" BOOLEAN NOT NULL DEFAULT true;

-- AlterTable
ALTER TABLE "ExamAttempt" ADD COLUMN     "isMakeup" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "makeupAuthId" INTEGER,
ADD COLUMN     "optionOrderMap" JSONB,
ADD COLUMN     "questionOrder" JSONB;

-- CreateTable
CREATE TABLE "MakeupAuthorization" (
    "id" SERIAL NOT NULL,
    "examId" INTEGER NOT NULL,
    "userId" INTEGER NOT NULL,
    "ticketId" INTEGER,
    "grantedById" INTEGER,
    "makeupGroupId" INTEGER,
    "reason" TEXT NOT NULL,
    "status" "MakeupStatus" NOT NULL DEFAULT 'GRANTED',
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MakeupAuthorization_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "MakeupAuthorization_userId_examId_status_idx" ON "MakeupAuthorization"("userId", "examId", "status");

-- CreateIndex
CREATE INDEX "MakeupAuthorization_ticketId_idx" ON "MakeupAuthorization"("ticketId");

-- CreateIndex
CREATE UNIQUE INDEX "ExamAttempt_makeupAuthId_key" ON "ExamAttempt"("makeupAuthId");

-- AddForeignKey
ALTER TABLE "Exam" ADD CONSTRAINT "Exam_makeupGroupId_fkey" FOREIGN KEY ("makeupGroupId") REFERENCES "QuestionGroup"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExamAttempt" ADD CONSTRAINT "ExamAttempt_makeupAuthId_fkey" FOREIGN KEY ("makeupAuthId") REFERENCES "MakeupAuthorization"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MakeupAuthorization" ADD CONSTRAINT "MakeupAuthorization_examId_fkey" FOREIGN KEY ("examId") REFERENCES "Exam"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MakeupAuthorization" ADD CONSTRAINT "MakeupAuthorization_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MakeupAuthorization" ADD CONSTRAINT "MakeupAuthorization_grantedById_fkey" FOREIGN KEY ("grantedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MakeupAuthorization" ADD CONSTRAINT "MakeupAuthorization_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "SupportTicket"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MakeupAuthorization" ADD CONSTRAINT "MakeupAuthorization_makeupGroupId_fkey" FOREIGN KEY ("makeupGroupId") REFERENCES "QuestionGroup"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Backfill existing OFFICIAL exams to single-attempt lock and actual question count
UPDATE "Exam" e
SET
  "maxAttempts" = 1,
  "questionsPerCandidate" = GREATEST(1, COALESCE((SELECT COUNT(*) FROM "ExamQuestion" eq WHERE eq."examId" = e.id), 1))
WHERE e."mode" = 'OFFICIAL';
