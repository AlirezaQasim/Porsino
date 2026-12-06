const asyncHandler = require('express-async-handler');
const questionService = require('../services/questionService');

const listQuestions = asyncHandler(async (req, res) => {
  const result = await questionService.listQuestions(req.query);
  res.json({ success: true, ...result });
});

const createQuestion = asyncHandler(async (req, res) => {
  const question = await questionService.createQuestion(req.body, req.user.id, req);
  res.status(201).json({ success: true, question });
});

const updateQuestion = asyncHandler(async (req, res) => {
  const question = await questionService.updateQuestion(Number(req.params.id), req.body, req.user.id, req);
  res.json({ success: true, question });
});

const deleteQuestion = asyncHandler(async (req, res) => {
  const result = await questionService.archiveOrDeleteQuestion(Number(req.params.id), req.user.id, req);
  res.json({ success: true, ...result });
});

const bulkImport = asyncHandler(async (req, res) => {
  const result = await questionService.bulkImportQuestions(req.body, req.user.id, req);
  res.status(201).json({ success: true, ...result });
});

module.exports = {
  listQuestions,
  createQuestion,
  updateQuestion,
  deleteQuestion,
  bulkImport,
};
