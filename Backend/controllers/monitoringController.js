const asyncHandler = require('express-async-handler');
const monitoringService = require('../services/monitoringService');
const { touchPresence } = require('../utils/presenceStore');
const { parsePositiveInt } = require('../utils/params');

const heartbeat = asyncHandler(async (req, res) => {
  touchPresence(req.user, {
    area: req.body?.area || 'OTHER',
    attemptId: req.body?.attemptId || null,
  });
  res.json({ success: true });
});

const getOverview = asyncHandler(async (req, res) => {
  const data = await monitoringService.getMonitoringOverview({
    mode: req.query.mode || 'ALL',
    fieldId: req.query.fieldId || null,
    search: req.query.search || '',
  });
  res.json({ success: true, ...data });
});

const getExamDetails = asyncHandler(async (req, res) => {
  const data = await monitoringService.getExamDetails(
    parsePositiveInt(req.params.id, 'id'),
    req.user,
    req,
  );
  res.json({ success: true, ...data });
});

const getCandidates = asyncHandler(async (req, res) => {
  const candidates = await monitoringService.listCandidatesOverview({
    search: req.query.search || '',
  });
  res.json({ success: true, candidates });
});

const getAttemptDiagnostics = asyncHandler(async (req, res) => {
  const data = await monitoringService.getAttemptDiagnostics(
    parsePositiveInt(req.params.attemptId, 'attemptId'),
    req.user,
    req,
  );
  res.json({ success: true, ...data });
});

module.exports = {
  heartbeat,
  getOverview,
  getExamDetails,
  getCandidates,
  getAttemptDiagnostics,
};
