const { z } = require('zod');

const createFieldSchema = z.object({
  code: z.string().trim().min(1).max(32),
  nameFa: z.string().trim().min(2).max(120),
  nameEn: z.string().trim().min(2).max(120),
  slug: z.string().trim().min(2).max(100).regex(/^[a-z0-9-]+$/i, 'Slug may contain letters, numbers, and hyphens').optional(),
  descriptionFa: z.string().trim().max(500).nullable().optional(),
  descriptionEn: z.string().trim().max(500).nullable().optional(),
  initialSubjectFa: z.string().trim().min(2).max(120).optional().or(z.literal('')),
  initialSubjectEn: z.string().trim().min(2).max(120).optional().or(z.literal('')),
  initialSubjectCoefficient: z.number().int().min(1).max(10).optional(),
});

const updateFieldSchema = z.object({
  code: z.string().trim().min(1).max(32).optional(),
  nameFa: z.string().trim().min(2).max(120).optional(),
  nameEn: z.string().trim().min(2).max(120).optional(),
  descriptionFa: z.string().trim().max(500).nullable().optional(),
  descriptionEn: z.string().trim().max(500).nullable().optional(),
}).refine((v) => Object.keys(v).length > 0, {
  message: 'Provide at least one field property to update.',
});

const createSubjectSchema = z.object({
  nameFa: z.string().trim().min(2).max(120),
  nameEn: z.string().trim().min(2).max(120).optional().or(z.literal('')),
  coefficient: z.number().int().min(1).max(10).default(1),
  defaultQuestionCount: z.number().int().min(1).max(100).default(15),
});

const updateSubjectSchema = z.object({
  nameFa: z.string().trim().min(2).max(120).optional(),
  nameEn: z.string().trim().min(2).max(120).optional(),
  coefficient: z.number().int().min(1).max(10).optional(),
  defaultQuestionCount: z.number().int().min(1).max(100).optional(),
}).refine((v) => Object.keys(v).length > 0, {
  message: 'Provide at least one subject property to update.',
});

const bulkDeleteQuestionsSchema = z.object({
  questionIds: z.array(z.number().int().positive()).max(500).optional(),
  groupId: z.union([z.number().int().positive(), z.literal('none')]).optional(),
  fieldId: z.number().int().positive().optional(),
  year: z.number().int().min(1370).max(1420).optional(),
  onlyArchived: z.boolean().optional(),
  mode: z.enum(['archive', 'permanent']).default('archive'),
  retentionDays: z.number().int().min(7).max(14).optional(),
}).refine(
  (v) => Boolean((v.questionIds && v.questionIds.length > 0) || v.groupId || v.year || v.onlyArchived),
  { message: 'Provide questionIds, groupId, year, or onlyArchived selector.' },
);

const questionBaseSchema = z.object({
  fieldId: z.number().int().positive(),
  subjectId: z.number().int().positive(),
  topicId: z.number().int().positive().nullable().optional(),
  groupId: z.number().int().positive().nullable().optional(),
  type: z.enum(['MCQ', 'SHORT_ANSWER']).default('MCQ'),
  textFa: z.string().trim().min(5),
  textEn: z.string().trim().nullable().optional(),
  optionA: z.string().trim().nullable().optional(),
  optionB: z.string().trim().nullable().optional(),
  optionC: z.string().trim().nullable().optional(),
  optionD: z.string().trim().nullable().optional(),
  optionAEn: z.string().trim().nullable().optional(),
  optionBEn: z.string().trim().nullable().optional(),
  optionCEn: z.string().trim().nullable().optional(),
  optionDEn: z.string().trim().nullable().optional(),
  correctOption: z.enum(['A', 'B', 'C', 'D']).nullable().optional(),
  sampleAnswerFa: z.string().trim().nullable().optional(),
  sampleAnswerEn: z.string().trim().nullable().optional(),
  explanationFa: z.string().trim().min(3),
  explanationEn: z.string().trim().nullable().optional(),
  difficulty: z.enum(['EASY', 'MEDIUM', 'HARD']).default('MEDIUM'),
  year: z.number().int().min(1370).max(1420),
  sourceRef: z.string().trim().max(200).nullable().optional(),
  status: z.enum(['DRAFT', 'PUBLISHED', 'ARCHIVED']).default('PUBLISHED'),
});

const questionBodySchema = questionBaseSchema.superRefine((val, ctx) => {
  if (val.type === 'MCQ') {
    if (!val.optionA || !val.optionB || !val.optionC || !val.optionD) {
      ctx.addIssue({ code: 'custom', message: 'All 4 options (A, B, C, D) are required for MCQ questions.' });
    }
    if (!val.correctOption) {
      ctx.addIssue({ code: 'custom', message: 'correctOption (A|B|C|D) is required for MCQ questions.' });
    }
  }
});

const questionUpdateSchema = questionBaseSchema.partial();

const bulkImportSchema = z.object({
  questions: z.array(questionBodySchema).max(500).optional(),
  csvText: z.string().max(500000).optional(),
  defaultFieldId: z.number().int().positive().optional(),
  defaultSubjectId: z.number().int().positive().optional(),
  defaultGroupId: z.number().int().positive().nullable().optional(),
}).refine((v) => Boolean((v.questions && v.questions.length > 0) || (v.csvText && v.csvText.trim().length > 0)), {
  message: 'Provide either questions JSON array or csvText.',
});

const questionGroupBaseSchema = z.object({
  slug: z.string().trim().min(2).max(100).regex(/^[a-z0-9-]+$/i, 'Slug may contain letters, numbers, and hyphens').optional(),
  fieldId: z.number().int().positive(),
  titleFa: z.string().trim().min(3).max(160),
  titleEn: z.string().trim().min(3).max(160),
  descriptionFa: z.string().trim().max(1000).nullable().optional(),
  descriptionEn: z.string().trim().max(1000).nullable().optional(),
  year: z.number().int().min(1370).max(1420),
  examDateLabelFa: z.string().trim().max(80).nullable().optional(),
  examDateLabelEn: z.string().trim().max(80).nullable().optional(),
  examDate: z.string().datetime().nullable().optional(),
  isActive: z.boolean().default(true),
});

const questionGroupSchema = questionGroupBaseSchema;
const questionGroupUpdateSchema = questionGroupBaseSchema.partial();

const officialExamBaseSchema = z.object({
  titleFa: z.string().trim().min(3).max(160),
  titleEn: z.string().trim().min(3).max(160),
  descriptionFa: z.string().trim().max(1000).nullable().optional(),
  descriptionEn: z.string().trim().max(1000).nullable().optional(),
  fieldId: z.number().int().positive(),
  questionGroupId: z.number().int().positive().nullable().optional(),
  makeupGroupId: z.number().int().positive().nullable().optional(),
  assemblyMode: z.enum(['FIXED', 'DYNAMIC_POOL']).default('DYNAMIC_POOL'),
  questionsPerCandidate: z.number().int().min(1).max(200).optional(),
  expectedCandidates: z.number().int().min(1).max(500).default(10),
  mcqCount: z.number().int().min(0).max(200).nullable().optional(),
  shortAnswerCount: z.number().int().min(0).max(100).nullable().optional(),
  minutesPerMcq: z.number().min(0.25).max(30).default(1.5),
  minutesPerShortAnswer: z.number().min(0.5).max(60).default(5),
  durationMinutes: z.number().int().min(1).max(480).optional(),
  negativeRatio: z.number().int().min(0).max(5).default(3),
  shuffleQuestions: z.boolean().default(true),
  shuffleOptions: z.boolean().default(true),
  maxAttempts: z.number().int().min(1).max(10).nullable().optional(),
  questionIds: z.array(z.number().int().positive()).max(500).default([]),
  isPublished: z.boolean().default(false),
  examDate: z.string().datetime().nullable().optional(),
  examDateLabelFa: z.string().trim().max(80).nullable().optional(),
  examDateLabelEn: z.string().trim().max(80).nullable().optional(),
  opensAt: z.string().datetime().nullable().optional(),
  closesAt: z.string().datetime().nullable().optional(),
  resultsReleaseAt: z.string().datetime().nullable().optional(),
  showAnswersAfterClose: z.boolean().default(true),
  preRegistrationOpen: z.boolean().default(false),
  registrationDeadline: z.string().datetime().nullable().optional(),
});

function validateExamDates(val, ctx) {
  if (val.opensAt && val.closesAt && Date.parse(val.closesAt) <= Date.parse(val.opensAt)) {
    ctx.addIssue({ code: 'custom', message: 'closesAt must be later than opensAt.' });
  }
  if (val.opensAt && val.resultsReleaseAt && Date.parse(val.resultsReleaseAt) < Date.parse(val.opensAt)) {
    ctx.addIssue({ code: 'custom', message: 'resultsReleaseAt cannot be earlier than opensAt.' });
  }
}

const createOfficialExamSchema = officialExamBaseSchema.superRefine((val, ctx) => {
  validateExamDates(val, ctx);
  if (
    val.assemblyMode === 'FIXED' &&
    (!val.questionIds || val.questionIds.length === 0) &&
    !val.questionGroupId
  ) {
    ctx.addIssue({ code: 'custom', message: 'Provide questionIds or a questionGroupId for a FIXED exam.' });
  }
});

const updateOfficialExamSchema = officialExamBaseSchema.partial().superRefine((val, ctx) => {
  validateExamDates(val, ctx);
});

const rejectExamRequestSchema = z.object({
  reason: z.string().trim().min(5).max(1000),
  closeTicket: z.boolean().default(true),
});

const grantMakeupSchema = z.object({
  examId: z.number().int().positive(),
  reason: z.string().trim().min(5).max(1000),
  expiresInHours: z.number().int().min(1).max(720).default(72),
  makeupGroupId: z.number().int().positive().nullable().optional(),
});

const startCustomExamSchema = z.object({
  fieldId: z.number().int().positive(),
  subjectIds: z.array(z.number().int().positive()).min(1).max(20),
  topicIds: z.array(z.number().int().positive()).optional(),
  difficulties: z.array(z.enum(['EASY', 'MEDIUM', 'HARD'])).optional(),
  yearFrom: z.number().int().min(1370).max(1420).optional(),
  yearTo: z.number().int().min(1370).max(1420).optional(),
  questionCount: z.number().int().min(1).max(100).default(15),
  durationMinutes: z.number().int().min(3).max(240).optional(),
  negativeRatio: z.number().int().min(0).max(5).default(3),
  includeShortAnswer: z.boolean().default(false),
});

const saveAnswerSchema = z.object({
  questionId: z.number().int().positive(),
  selectedOption: z.enum(['A', 'B', 'C', 'D']).nullable().optional(),
  textAnswer: z.string().max(4000).nullable().optional(),
  isFlagged: z.boolean().optional(),
});

const blurEventSchema = z.object({
  eventType: z.enum(['TAB_HIDDEN', 'WINDOW_BLUR']).default('TAB_HIDDEN'),
});

const syncAnswerItemSchema = z.object({
  questionId: z.number().int().positive(),
  selectedOption: z.enum(['A', 'B', 'C', 'D']).nullable().optional(),
  textAnswer: z.string().max(4000).nullable().optional(),
  isFlagged: z.boolean().optional(),
  updatedAt: z.string().datetime().optional(),
});

const syncBlurItemSchema = z.object({
  eventType: z.enum(['TAB_HIDDEN', 'WINDOW_BLUR']).default('TAB_HIDDEN'),
  at: z.string().datetime().optional(),
});

const syncAttemptSchema = z.object({
  answers: z.array(syncAnswerItemSchema).max(200).default([]),
  blurEvents: z.array(syncBlurItemSchema).max(100).default([]),
});

const submitAttemptSchema = z.object({
  answers: z.array(syncAnswerItemSchema).max(200).optional(),
  blurEvents: z.array(syncBlurItemSchema).max(100).optional(),
}).optional();

const gradeAnswerSchema = z.object({
  manualScore: z.number().min(0).max(1),
  graderNote: z.string().trim().max(1000).optional(),
  finalizeAttempt: z.boolean().default(false),
});

const createTicketSchema = z.object({
  category: z.enum(['TECHNICAL', 'SCORE_APPEAL', 'QUESTION_ISSUE', 'ACCOUNT']).default('TECHNICAL'),
  priority: z.enum(['LOW', 'NORMAL', 'HIGH']).default('NORMAL'),
  subject: z.string().trim().min(3).max(180),
  body: z.string().trim().min(5).max(3000),
  attemptId: z.number().int().positive().nullable().optional(),
  questionId: z.number().int().positive().nullable().optional(),
});

const replyTicketSchema = z.object({
  body: z.string().trim().min(1).max(3000),
  isInternal: z.boolean().default(false),
});

const ticketStatusSchema = z.object({
  status: z.enum(['OPEN', 'IN_REVIEW', 'RESOLVED', 'CLOSED']),
});

module.exports = {
  createFieldSchema,
  updateFieldSchema,
  createSubjectSchema,
  updateSubjectSchema,
  questionBodySchema,
  questionUpdateSchema,
  bulkImportSchema,
  bulkDeleteQuestionsSchema,
  questionGroupSchema,
  questionGroupUpdateSchema,
  createOfficialExamSchema,
  updateOfficialExamSchema,
  rejectExamRequestSchema,
  grantMakeupSchema,
  startCustomExamSchema,
  saveAnswerSchema,
  blurEventSchema,
  syncAttemptSchema,
  submitAttemptSchema,
  gradeAnswerSchema,
  createTicketSchema,
  replyTicketSchema,
  ticketStatusSchema,
};
