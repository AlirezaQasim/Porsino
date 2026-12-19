const asyncHandler = require('express-async-handler');
const questionService = require('../services/questionService');
const { parsePositiveInt } = require('../utils/params');

const listGroups = asyncHandler(async (req, res) => {
  const groups = await questionService.listQuestionGroups(req.query, req.user);
  res.json({ success: true, groups });
});

const createGroup = asyncHandler(async (req, res) => {
  const group = await questionService.createQuestionGroup(req.body, req.user, req);
  res.status(201).json({ success: true, group });
});

const updateGroup = asyncHandler(async (req, res) => {
  const group = await questionService.updateQuestionGroup(parsePositiveInt(req.params.id, 'id'), req.body, req.user, req);
  res.json({ success: true, group });
});

const deleteGroup = asyncHandler(async (req, res) => {
  const mode = req.query.mode === 'permanent' ? 'permanent' : 'archive';
  const deleteQuestions = req.query.deleteQuestions === 'true';
  const retentionDays = req.query.retentionDays ? Number(req.query.retentionDays) : null;
  const result = await questionService.deleteQuestionGroup(
    parsePositiveInt(req.params.id, 'id'),
    req.user,
    { mode, deleteQuestions, retentionDays },
    req,
  );
  res.json({ success: true, ...result });
});

const listQuestions = asyncHandler(async (req, res) => {
  const result = await questionService.listQuestions(req.query, req.user);
  res.json({ success: true, ...result });
});

const getQuestion = asyncHandler(async (req, res) => {
  const question = await questionService.getQuestionById(parsePositiveInt(req.params.id, 'id'), req.user);
  res.json({ success: true, question });
});

const createQuestion = asyncHandler(async (req, res) => {
  const question = await questionService.createQuestion(req.body, req.user, req);
  res.status(201).json({ success: true, question });
});

const updateQuestion = asyncHandler(async (req, res) => {
  const question = await questionService.updateQuestion(parsePositiveInt(req.params.id, 'id'), req.body, req.user, req);
  res.json({ success: true, question });
});

const deleteQuestion = asyncHandler(async (req, res) => {
  const mode = req.query.mode === 'permanent' ? 'permanent' : 'archive';
  const retentionDays = req.query.retentionDays ? Number(req.query.retentionDays) : null;
  const result = await questionService.archiveOrDeleteQuestion(
    parsePositiveInt(req.params.id, 'id'),
    req.user,
    req,
    { mode, retentionDays },
  );
  res.json({ success: true, ...result });
});

const bulkImport = asyncHandler(async (req, res) => {
  const result = await questionService.bulkImportQuestions(req.body, req.user, req);
  res.status(201).json({ success: true, ...result });
});

const bulkDelete = asyncHandler(async (req, res) => {
  const result = await questionService.bulkDeleteQuestions(req.body, req.user, req);
  res.json({ success: true, ...result });
});

module.exports = {
  listGroups,
  createGroup,
  updateGroup,
  deleteGroup,
  listQuestions,
  getQuestion,
  createQuestion,
  updateQuestion,
  deleteQuestion,
  bulkImport,
  bulkDelete,
};
