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

const listQuestions = asyncHandler(async (req, res) => {
  const result = await questionService.listQuestions(req.query, req.user);
  res.json({ success: true, ...result });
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
  const result = await questionService.archiveOrDeleteQuestion(parsePositiveInt(req.params.id, 'id'), req.user, req);
  res.json({ success: true, ...result });
});

const bulkImport = asyncHandler(async (req, res) => {
  const result = await questionService.bulkImportQuestions(req.body, req.user, req);
  res.status(201).json({ success: true, ...result });
});

module.exports = {
  listGroups,
  createGroup,
  updateGroup,
  listQuestions,
  createQuestion,
  updateQuestion,
  deleteQuestion,
  bulkImport,
};
