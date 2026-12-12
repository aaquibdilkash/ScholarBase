-- CreateEnum
CREATE TYPE "ExamType" AS ENUM ('UGC_NET', 'CSIR_NET', 'SET', 'BET', 'OTHER');

-- CreateEnum
CREATE TYPE "ExamPaperKind" AS ENUM ('PAPER_1', 'PAPER_2', 'COMBINED');

-- CreateEnum
CREATE TYPE "ExamQuestionType" AS ENUM ('SINGLE_CHOICE', 'MULTI_STATEMENT', 'ASSERTION_REASON', 'MATCH_THE_FOLLOWING', 'SEQUENCE_ORDER', 'PASSAGE_BASED', 'DATA_INTERPRETATION');

-- CreateEnum
CREATE TYPE "QuestionAnswerStatus" AS ENUM ('SINGLE', 'MULTIPLE', 'DROPPED');

-- CreateEnum
CREATE TYPE "QuestionReviewStatus" AS ENUM ('DRAFT', 'AUTO_EXTRACTED', 'VERIFIED', 'NEEDS_REVIEW');

-- CreateEnum
CREATE TYPE "CorrectionField" AS ENUM ('ANSWER_KEY', 'STEM', 'OPTIONS', 'EXPLANATION', 'UNIT_TAG', 'OTHER');

-- CreateEnum
CREATE TYPE "CorrectionStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "MockAttemptMode" AS ENUM ('FULL_MOCK', 'PYQ_PAPER', 'UNIT_PRACTICE');

-- CreateEnum
CREATE TYPE "MockAttemptStatus" AS ENUM ('IN_PROGRESS', 'SUBMITTED', 'TIMED_OUT');

-- AlterTable
ALTER TABLE "User" ADD COLUMN "examQuestionCount" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "ExamSubject" (
    "id" TEXT NOT NULL,
    "examType" "ExamType" NOT NULL DEFAULT 'UGC_NET',
    "paperKind" "ExamPaperKind" NOT NULL DEFAULT 'PAPER_2',
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "description" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ExamSubject_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExamSyllabusUnit" (
    "id" TEXT NOT NULL,
    "subjectId" TEXT NOT NULL,
    "unitNumber" INTEGER NOT NULL,
    "code" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "topics" TEXT[],
    "description" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ExamSyllabusUnit_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExamPaper" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "examType" "ExamType" NOT NULL DEFAULT 'UGC_NET',
    "paperKind" "ExamPaperKind" NOT NULL DEFAULT 'PAPER_2',
    "subjectId" TEXT NOT NULL,
    "year" INTEGER,
    "session" TEXT,
    "shift" TEXT,
    "examDate" TIMESTAMP(3),
    "conductingBody" TEXT,
    "isMockOnly" BOOLEAN NOT NULL DEFAULT false,
    "durationMinutes" INTEGER NOT NULL DEFAULT 120,
    "totalMarks" INTEGER NOT NULL DEFAULT 200,
    "isPublished" BOOLEAN NOT NULL DEFAULT false,
    "attemptCount" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ExamPaper_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QuestionGroup" (
    "id" TEXT NOT NULL,
    "paperId" TEXT,
    "title" TEXT,
    "stimulusText" TEXT NOT NULL,
    "stimulusHtml" TEXT,
    "imageUrl" TEXT,
    "imageAlt" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "QuestionGroup_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExamQuestion" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "isIndexable" BOOLEAN NOT NULL DEFAULT false,
    "reviewStatus" "QuestionReviewStatus" NOT NULL DEFAULT 'AUTO_EXTRACTED',
    "canonicalQuestionId" TEXT,
    "examType" "ExamType" NOT NULL DEFAULT 'UGC_NET',
    "paperKind" "ExamPaperKind" NOT NULL DEFAULT 'PAPER_2',
    "subjectId" TEXT NOT NULL,
    "unitId" TEXT,
    "paperId" TEXT,
    "questionGroupId" TEXT,
    "questionNumber" INTEGER,
    "externalQuestionId" TEXT,
    "topic" TEXT,
    "questionType" "ExamQuestionType" NOT NULL DEFAULT 'SINGLE_CHOICE',
    "difficulty" TEXT,
    "marks" INTEGER NOT NULL DEFAULT 2,
    "negativeMarks" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "stem" TEXT NOT NULL,
    "stemHtml" TEXT,
    "imageUrl" TEXT,
    "imageAlt" TEXT,
    "options" JSONB NOT NULL,
    "correctOptionIds" TEXT[],
    "answerStatus" "QuestionAnswerStatus" NOT NULL DEFAULT 'SINGLE',
    "explanation" TEXT,
    "explanationHtml" TEXT,
    "sourceNotes" TEXT,
    "authorId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "editedAt" TIMESTAMP(3),
    "isFrozen" BOOLEAN NOT NULL DEFAULT false,
    "hasActiveAppeal" BOOLEAN NOT NULL DEFAULT false,
    "isDeleted" BOOLEAN NOT NULL DEFAULT false,
    "deletedByType" "DeletedByType",
    "deletedById" TEXT,
    "reportCount" INTEGER NOT NULL DEFAULT 0,
    "totalVotes" INTEGER NOT NULL DEFAULT 0,
    "totalBookmarks" INTEGER NOT NULL DEFAULT 0,
    "totalComments" INTEGER NOT NULL DEFAULT 0,
    "trendingScore" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "attemptCount" INTEGER NOT NULL DEFAULT 0,
    "correctCount" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "ExamQuestion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExamQuestionVote" (
    "id" TEXT NOT NULL,
    "questionId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "voteType" "VoteType" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ExamQuestionVote_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExamQuestionBookmark" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "questionId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ExamQuestionBookmark_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExamQuestionComment" (
    "id" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "questionId" TEXT NOT NULL,
    "parentId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "editedAt" TIMESTAMP(3),
    "authorId" TEXT NOT NULL,
    "totalVotes" INTEGER NOT NULL DEFAULT 0,
    "totalReplies" INTEGER NOT NULL DEFAULT 0,
    "reportCount" INTEGER NOT NULL DEFAULT 0,
    "isDeleted" BOOLEAN NOT NULL DEFAULT false,
    "deletedByType" "DeletedByType",
    "deletedById" TEXT,
    "isFrozen" BOOLEAN NOT NULL DEFAULT false,
    "hasActiveAppeal" BOOLEAN NOT NULL DEFAULT false,
    "mentions" JSONB,

    CONSTRAINT "ExamQuestionComment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExamQuestionCommentVote" (
    "id" TEXT NOT NULL,
    "commentId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "voteType" "VoteType" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ExamQuestionCommentVote_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QuestionCorrection" (
    "id" TEXT NOT NULL,
    "questionId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "field" "CorrectionField" NOT NULL DEFAULT 'ANSWER_KEY',
    "suggestedAnswerIds" TEXT[],
    "suggestedText" TEXT,
    "reason" TEXT NOT NULL,
    "status" "CorrectionStatus" NOT NULL DEFAULT 'PENDING',
    "reviewedById" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "reviewNote" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "QuestionCorrection_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MockAttempt" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "paperId" TEXT,
    "examType" "ExamType" NOT NULL DEFAULT 'UGC_NET',
    "subjectId" TEXT,
    "unitId" TEXT,
    "mode" "MockAttemptMode" NOT NULL DEFAULT 'PYQ_PAPER',
    "status" "MockAttemptStatus" NOT NULL DEFAULT 'IN_PROGRESS',
    "totalQuestions" INTEGER NOT NULL DEFAULT 0,
    "attemptedCount" INTEGER NOT NULL DEFAULT 0,
    "correctCount" INTEGER NOT NULL DEFAULT 0,
    "incorrectCount" INTEGER NOT NULL DEFAULT 0,
    "score" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "maxScore" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "accuracy" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "timeTakenSeconds" INTEGER NOT NULL DEFAULT 0,
    "durationLimitSeconds" INTEGER NOT NULL DEFAULT 7200,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "submittedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MockAttempt_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MockResponse" (
    "id" TEXT NOT NULL,
    "attemptId" TEXT NOT NULL,
    "questionId" TEXT NOT NULL,
    "selectedOptionIds" TEXT[],
    "isCorrect" BOOLEAN,
    "isMarkedForReview" BOOLEAN NOT NULL DEFAULT false,
    "timeSpentSeconds" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MockResponse_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ExamSubject_slug_key" ON "ExamSubject"("slug");
CREATE UNIQUE INDEX "ExamSubject_examType_paperKind_code_key" ON "ExamSubject"("examType", "paperKind", "code");
CREATE INDEX "ExamSubject_examType_isActive_idx" ON "ExamSubject"("examType", "isActive");

-- CreateIndex
CREATE UNIQUE INDEX "ExamSyllabusUnit_subjectId_unitNumber_key" ON "ExamSyllabusUnit"("subjectId", "unitNumber");
CREATE UNIQUE INDEX "ExamSyllabusUnit_subjectId_slug_key" ON "ExamSyllabusUnit"("subjectId", "slug");
CREATE INDEX "ExamSyllabusUnit_subjectId_unitNumber_idx" ON "ExamSyllabusUnit"("subjectId", "unitNumber");

-- CreateIndex
CREATE UNIQUE INDEX "ExamPaper_slug_key" ON "ExamPaper"("slug");
CREATE INDEX "ExamPaper_examType_subjectId_year_idx" ON "ExamPaper"("examType", "subjectId", "year" DESC);
CREATE INDEX "ExamPaper_isPublished_createdAt_idx" ON "ExamPaper"("isPublished", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "QuestionGroup_paperId_idx" ON "QuestionGroup"("paperId");

-- CreateIndex
CREATE UNIQUE INDEX "ExamQuestion_slug_key" ON "ExamQuestion"("slug");
CREATE INDEX "ExamQuestion_createdAt_idx" ON "ExamQuestion"("createdAt" DESC);
CREATE INDEX "ExamQuestion_trendingScore_idx" ON "ExamQuestion"("trendingScore" DESC);
CREATE INDEX "ExamQuestion_authorId_createdAt_idx" ON "ExamQuestion"("authorId", "createdAt" DESC);
CREATE INDEX "ExamQuestion_subjectId_unitId_createdAt_idx" ON "ExamQuestion"("subjectId", "unitId", "createdAt" DESC);
CREATE INDEX "ExamQuestion_paperId_questionNumber_idx" ON "ExamQuestion"("paperId", "questionNumber");
CREATE INDEX "ExamQuestion_isDeleted_isIndexable_createdAt_idx" ON "ExamQuestion"("isDeleted", "isIndexable", "createdAt" DESC);
CREATE INDEX "ExamQuestion_externalQuestionId_idx" ON "ExamQuestion"("externalQuestionId");

-- CreateIndex
CREATE UNIQUE INDEX "ExamQuestionVote_questionId_userId_key" ON "ExamQuestionVote"("questionId", "userId");

-- CreateIndex
CREATE UNIQUE INDEX "ExamQuestionBookmark_userId_questionId_key" ON "ExamQuestionBookmark"("userId", "questionId");
CREATE INDEX "ExamQuestionBookmark_userId_createdAt_idx" ON "ExamQuestionBookmark"("userId", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "ExamQuestionComment_questionId_createdAt_idx" ON "ExamQuestionComment"("questionId", "createdAt" DESC);
CREATE INDEX "ExamQuestionComment_parentId_createdAt_idx" ON "ExamQuestionComment"("parentId", "createdAt" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "ExamQuestionCommentVote_commentId_userId_key" ON "ExamQuestionCommentVote"("commentId", "userId");

-- CreateIndex
CREATE INDEX "QuestionCorrection_questionId_status_idx" ON "QuestionCorrection"("questionId", "status");
CREATE INDEX "QuestionCorrection_status_createdAt_idx" ON "QuestionCorrection"("status", "createdAt" DESC);
CREATE INDEX "QuestionCorrection_userId_createdAt_idx" ON "QuestionCorrection"("userId", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "MockAttempt_userId_createdAt_idx" ON "MockAttempt"("userId", "createdAt" DESC);
CREATE INDEX "MockAttempt_paperId_status_score_timeTakenSeconds_idx" ON "MockAttempt"("paperId", "status", "score" DESC, "timeTakenSeconds" ASC);

-- CreateIndex
CREATE UNIQUE INDEX "MockResponse_attemptId_questionId_key" ON "MockResponse"("attemptId", "questionId");
CREATE INDEX "MockResponse_questionId_idx" ON "MockResponse"("questionId");

-- AddForeignKey
ALTER TABLE "ExamSyllabusUnit" ADD CONSTRAINT "ExamSyllabusUnit_subjectId_fkey" FOREIGN KEY ("subjectId") REFERENCES "ExamSubject"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExamPaper" ADD CONSTRAINT "ExamPaper_subjectId_fkey" FOREIGN KEY ("subjectId") REFERENCES "ExamSubject"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuestionGroup" ADD CONSTRAINT "QuestionGroup_paperId_fkey" FOREIGN KEY ("paperId") REFERENCES "ExamPaper"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExamQuestion" ADD CONSTRAINT "ExamQuestion_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExamQuestion" ADD CONSTRAINT "ExamQuestion_subjectId_fkey" FOREIGN KEY ("subjectId") REFERENCES "ExamSubject"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExamQuestion" ADD CONSTRAINT "ExamQuestion_unitId_fkey" FOREIGN KEY ("unitId") REFERENCES "ExamSyllabusUnit"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExamQuestion" ADD CONSTRAINT "ExamQuestion_paperId_fkey" FOREIGN KEY ("paperId") REFERENCES "ExamPaper"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExamQuestion" ADD CONSTRAINT "ExamQuestion_questionGroupId_fkey" FOREIGN KEY ("questionGroupId") REFERENCES "QuestionGroup"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExamQuestion" ADD CONSTRAINT "ExamQuestion_canonicalQuestionId_fkey" FOREIGN KEY ("canonicalQuestionId") REFERENCES "ExamQuestion"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExamQuestionVote" ADD CONSTRAINT "ExamQuestionVote_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "ExamQuestion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExamQuestionVote" ADD CONSTRAINT "ExamQuestionVote_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExamQuestionBookmark" ADD CONSTRAINT "ExamQuestionBookmark_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExamQuestionBookmark" ADD CONSTRAINT "ExamQuestionBookmark_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "ExamQuestion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExamQuestionComment" ADD CONSTRAINT "ExamQuestionComment_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "ExamQuestion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExamQuestionComment" ADD CONSTRAINT "ExamQuestionComment_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExamQuestionComment" ADD CONSTRAINT "ExamQuestionComment_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "ExamQuestionComment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExamQuestionCommentVote" ADD CONSTRAINT "ExamQuestionCommentVote_commentId_fkey" FOREIGN KEY ("commentId") REFERENCES "ExamQuestionComment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExamQuestionCommentVote" ADD CONSTRAINT "ExamQuestionCommentVote_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuestionCorrection" ADD CONSTRAINT "QuestionCorrection_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "ExamQuestion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuestionCorrection" ADD CONSTRAINT "QuestionCorrection_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuestionCorrection" ADD CONSTRAINT "QuestionCorrection_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MockAttempt" ADD CONSTRAINT "MockAttempt_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MockAttempt" ADD CONSTRAINT "MockAttempt_paperId_fkey" FOREIGN KEY ("paperId") REFERENCES "ExamPaper"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MockAttempt" ADD CONSTRAINT "MockAttempt_subjectId_fkey" FOREIGN KEY ("subjectId") REFERENCES "ExamSubject"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MockAttempt" ADD CONSTRAINT "MockAttempt_unitId_fkey" FOREIGN KEY ("unitId") REFERENCES "ExamSyllabusUnit"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MockResponse" ADD CONSTRAINT "MockResponse_attemptId_fkey" FOREIGN KEY ("attemptId") REFERENCES "MockAttempt"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MockResponse" ADD CONSTRAINT "MockResponse_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "ExamQuestion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Trigram search index for ExamQuestion.stem (used by tri-split search).
CREATE INDEX IF NOT EXISTS "ExamQuestion_stem_trgm_idx" ON "ExamQuestion" USING GIN ("stem" gin_trgm_ops);

