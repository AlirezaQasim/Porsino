const asyncHandler = require('express-async-handler');
const taxonomyService = require('../services/taxonomyService');
const examService = require('../services/examService');
const { parsePositiveInt } = require('../utils/params');

const getTaxonomy = asyncHandler(async (_req, res) => {
  const fields = await taxonomyService.listTaxonomy();
  res.json({ success: true, fields });
});

const createField = asyncHandler(async (req, res) => {
  const field = await taxonomyService.createField(req.body, req.user, req);
  res.status(201).json({ success: true, field });
});

const updateField = asyncHandler(async (req, res) => {
  const field = await taxonomyService.updateField(parsePositiveInt(req.params.fieldId, 'fieldId'), req.body, req.user, req);
  res.json({ success: true, field });
});

const deleteField = asyncHandler(async (req, res) => {
  const mode = req.query.mode === 'permanent' ? 'permanent' : 'archive';
  const includeChildren = req.query.includeChildren !== 'false';
  const retentionDays = req.query.retentionDays ? Number(req.query.retentionDays) : null;
  const result = await taxonomyService.deleteField(
    parsePositiveInt(req.params.fieldId, 'fieldId'),
    req.user,
    req,
    { mode, includeChildren, retentionDays },
  );
  res.json({ success: true, ...result });
});

const createSubject = asyncHandler(async (req, res) => {
  const subject = await taxonomyService.createSubject(
    parsePositiveInt(req.params.fieldId, 'fieldId'),
    req.body,
    req.user,
    req,
  );
  res.status(201).json({ success: true, subject });
});

const updateSubject = asyncHandler(async (req, res) => {
  const subject = await taxonomyService.updateSubject(
    parsePositiveInt(req.params.subjectId, 'subjectId'),
    req.body,
    req.user,
    req,
  );
  res.json({ success: true, subject });
});

const deleteSubject = asyncHandler(async (req, res) => {
  const mode = req.query.mode === 'permanent' ? 'permanent' : 'archive';
  const includeChildren = req.query.includeChildren !== 'false';
  const retentionDays = req.query.retentionDays ? Number(req.query.retentionDays) : null;
  const result = await taxonomyService.deleteSubject(
    parsePositiveInt(req.params.subjectId, 'subjectId'),
    req.user,
    req,
    { mode, includeChildren, retentionDays },
  );
  res.json({ success: true, ...result });
});

const getOfficialPoolStats = asyncHandler(async (req, res) => {
  const stats = await examService.getOfficialPoolStats(
    {
      fieldId: req.query.fieldId,
      groupId: req.query.groupId || null,
      makeupGroupId: req.query.makeupGroupId || null,
    },
    req.user,
  );
  res.json({ success: true, ...stats });
});

const getOfficialExams = asyncHandler(async (req, res) => {
  const exams = await examService.listOfficialExams(req.user);
  res.json({ success: true, exams });
});

const getUpcomingExams = asyncHandler(async (req, res) => {
  const exams = await examService.getUpcomingAnnouncements(req.user);
  res.json({ success: true, exams });
});

const registerForExam = asyncHandler(async (req, res) => {
  const registration = await examService.preRegisterForExam(parsePositiveInt(req.params.id, 'id'), req.user, req);
  res.status(201).json({ success: true, registration });
});

const unregisterFromExam = asyncHandler(async (req, res) => {
  await examService.cancelExamRegistration(parsePositiveInt(req.params.id, 'id'), req.user, req);
  res.json({ success: true });
});

const createOfficialExam = asyncHandler(async (req, res) => {
  const exam = await examService.createOfficialExam(req.body, req.user, req);
  res.status(201).json({ success: true, exam });
});

const updateOfficialExam = asyncHandler(async (req, res) => {
  const exam = await examService.updateOfficialExam(
    parsePositiveInt(req.params.id, 'id'),
    req.body,
    req.user,
    req,
  );
  res.json({ success: true, exam });
});

const togglePublishExam = asyncHandler(async (req, res) => {
  const exam = await examService.togglePublishExam(
    parsePositiveInt(req.params.id, 'id'),
    Boolean(req.body.isPublished),
    req.user,
    req,
  );
  res.json({ success: true, exam });
});

const startOfficialExam = asyncHandler(async (req, res) => {
  const attempt = await examService.startOfficialExam(parsePositiveInt(req.params.id, 'id'), req.user);
  res.status(201).json({ success: true, attemptId: attempt.id });
});

const startCustomExam = asyncHandler(async (req, res) => {
  const attempt = await examService.startCustomExam(req.body, req.user);
  res.status(201).json({ success: true, attemptId: attempt.id });
});

const getAttempt = asyncHandler(async (req, res) => {
  const attempt = await examService.getAttemptState(parsePositiveInt(req.params.attemptId, 'attemptId'), req.user);
  res.json({ success: true, attempt });
});

const saveAnswer = asyncHandler(async (req, res) => {
  const answer = await examService.saveAttemptAnswer(
    parsePositiveInt(req.params.attemptId, 'attemptId'),
    req.user.id,
    req.body,
  );
  res.json({ success: true, answer });
});

const recordBlur = asyncHandler(async (req, res) => {
  const result = await examService.recordBlurEvent(
    parsePositiveInt(req.params.attemptId, 'attemptId'),
    req.user.id,
    req.body.eventType,
  );
  res.json({ success: true, ...(result || { tabSwitchCount: 0 }) });
});

const syncAttempt = asyncHandler(async (req, res) => {
  const result = await examService.syncAttemptBatch(
    parsePositiveInt(req.params.attemptId, 'attemptId'),
    req.user.id,
    req.body,
  );
  res.json({ success: true, ...result });
});

const submitAttempt = asyncHandler(async (req, res) => {
  const attempt = await examService.submitAttempt(
    parsePositiveInt(req.params.attemptId, 'attemptId'),
    req.user.id,
    req.body || null,
  );
  res.json({ success: true, attempt });
});

const getReportCard = asyncHandler(async (req, res) => {
  const reportCard = await examService.getReportCard(
    parsePositiveInt(req.params.attemptId, 'attemptId'),
    req.user,
  );
  res.json({ success: true, reportCard });
});

const getMyReportCards = asyncHandler(async (req, res) => {
  const attempts = await examService.listMyReportCards(req.user.id);
  res.json({ success: true, attempts });
});

module.exports = {
  getTaxonomy,
  createField,
  updateField,
  deleteField,
  createSubject,
  updateSubject,
  deleteSubject,
  getOfficialPoolStats,
  getOfficialExams,
  getUpcomingExams,
  registerForExam,
  unregisterFromExam,
  createOfficialExam,
  updateOfficialExam,
  togglePublishExam,
  startOfficialExam,
  startCustomExam,
  getAttempt,
  saveAnswer,
  recordBlur,
  syncAttempt,
  submitAttempt,
  getReportCard,
  getMyReportCards,
};
