const asyncHandler = require('express-async-handler');
const archiveService = require('../services/archiveService');
const { parsePositiveInt } = require('../utils/params');

const getArchive = asyncHandler(async (req, res) => {
  const result = await archiveService.listArchive(
    {
      type: req.query.type || 'all',
      search: req.query.search || '',
    },
    req.user,
  );
  res.json({ success: true, ...result });
});

const restoreItem = asyncHandler(async (req, res) => {
  const result = await archiveService.restoreArchivedItem(
    req.params.kind,
    parsePositiveInt(req.params.id, 'id'),
    req.user,
    { targetStatus: req.body?.targetStatus || 'PUBLISHED' },
    req,
  );
  res.json({ success: true, ...result });
});

const purgeItem = asyncHandler(async (req, res) => {
  const result = await archiveService.physicallyDeleteArchivedItem(
    req.params.kind,
    parsePositiveInt(req.params.id, 'id'),
    req.user,
    req,
  );
  res.json({ success: true, ...result });
});

const purgeExpired = asyncHandler(async (req, res) => {
  const result = await archiveService.purgeExpiredArchived({
    actor: req.user,
    req,
  });
  res.json({ success: true, ...result });
});

module.exports = {
  getArchive,
  restoreItem,
  purgeItem,
  purgeExpired,
};
