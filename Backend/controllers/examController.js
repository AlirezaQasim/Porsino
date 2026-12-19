const asyncHandler = require('express-async-handler');
const taxonomyService = require('../services/taxonomyService');
const examService = require('../services/examService');

const getTaxonomy = asyncHandler(async (_req, res) => {
  const fields = await taxonomyService.listTaxonomy();
  res.json({ success: true, fields });
});

const getOfficialExams = asyncHandler(async (req, res) => {
  const exams = await examService.listOfficialExams(req.user);
  res.json({ success: true, exams });
});

const createOfficialExam = asyncHandler(async (req, res) => {
  const exam = await examService.createOfficialExam(req.body, req.user.id, req);
  res.status(201).json({ success: true, exam });
});

const togglePublishExam = asyncHandler(async (req, res) => {
  const exam = await examService.togglePublishExam(
    Number(req.params.id),
    Boolean(req.body.isPublished),
    req.user.id,
    req,
  );
  res.json({ success: true, exam });
});

const startOfficialExam = asyncHandler(async (req, res) => {
  const attempt = await examService.startOfficialExam(Number(req.params.id), req.user.id);
  res.status(201).json({ success: true, attemptId: attempt.id });
});

const startCustomExam = asyncHandler(async (req, res) => {
  const attempt = await examService.startCustomExam(req.body, req.user.id);
  res.status(201).json({ success: true, attemptId: attempt.id });
});

const getAttempt = asyncHandler(async (req, res) => {
  const attempt = await examService.getAttemptState(Number(req.params.attemptId), req.user);
  res.json({ success: true, attempt });
});

const saveAnswer = asyncHandler(async (req, res) => {
  const answer = await examService.saveAttemptAnswer(Number(req.params.attemptId), req.user.id, req.body);
  res.json({ success: true, answer });
});

const recordBlur = asyncHandler(async (req, res) => {
  const result = await examService.recordBlurEvent(
    Number(req.params.attemptId),
    req.user.id,
    req.body.eventType,
  );
  res.json({ success: true, ...(result || { tabSwitchCount: 0 }) });
});

const syncAttempt = asyncHandler(async (req, res) => {
  const result = await examService.syncAttemptBatch(
    Number(req.params.attemptId),
    req.user.id,
    req.body,
  );
  res.json({ success: true, ...result });
});

const submitAttempt = asyncHandler(async (req, res) => {
  const attempt = await examService.submitAttempt(
    Number(req.params.attemptId),
    req.user.id,
    req.body || null,
  );
  res.json({ success: true, attempt });
});

const getReportCard = asyncHandler(async (req, res) => {
  const reportCard = await examService.getReportCard(Number(req.params.attemptId), req.user);
  res.json({ success: true, reportCard });
});

const getMyReportCards = asyncHandler(async (req, res) => {
  const attempts = await examService.listMyReportCards(req.user.id);
  res.json({ success: true, attempts });
});

module.exports = {
  getTaxonomy,
  getOfficialExams,
  createOfficialExam,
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
