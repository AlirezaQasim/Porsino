const { AppError } = require('../middleware/errorMiddleware');

function parsePositiveInt(value, label = 'id') {
  const raw = typeof value === 'string' ? value.trim() : String(value ?? '');
  if (!/^\d+$/.test(raw)) {
    throw new AppError(400, 'INVALID_ID', `Invalid numeric parameter: ${label}.`);
  }
  const parsed = Number(raw);
  if (!Number.isSafeInteger(parsed) || parsed <= 0) {
    throw new AppError(400, 'INVALID_ID', `Parameter ${label} must be a positive integer.`);
  }
  return parsed;
}

function parseOptionalPositiveInt(value) {
  if (value === undefined || value === null || value === '') return undefined;
  const raw = typeof value === 'string' ? value.trim() : String(value);
  if (!/^\d+$/.test(raw)) return undefined;
  const parsed = Number(raw);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : undefined;
}

module.exports = {
  parsePositiveInt,
  parseOptionalPositiveInt,
};
