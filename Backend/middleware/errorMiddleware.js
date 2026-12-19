const { ZodError } = require('zod');

class AppError extends Error {
  constructor(statusCode, code, message, details = undefined) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

function notFound(req, res, next) {
  next(new AppError(404, 'ROUTE_NOT_FOUND', `Route not found: ${req.method} ${req.originalUrl}`));
}

function errorHandler(err, req, res, _next) {
  if (err instanceof AppError) {
    return res.status(err.statusCode).json({
      success: false,
      code: err.code,
      message: err.message,
      ...(err.details ? { details: err.details } : {}),
    });
  }

  if (err instanceof ZodError) {
    return res.status(400).json({
      success: false,
      code: 'VALIDATION_ERROR',
      message: 'Input validation failed.',
      details: err.issues.map((issue) => ({
        path: issue.path.join('.'),
        message: issue.message,
      })),
    });
  }

  // Prisma known request errors
  if (err && err.code === 'P2002') {
    return res.status(409).json({
      success: false,
      code: 'UNIQUE_CONSTRAINT_VIOLATION',
      message: 'A record with this unique field already exists.',
      details: err.meta,
    });
  }

  if (err && err.code === 'P2025') {
    return res.status(404).json({
      success: false,
      code: 'RECORD_NOT_FOUND',
      message: 'Requested record was not found.',
    });
  }

  if (err && err.code === 'P2003') {
    return res.status(409).json({
      success: false,
      code: 'FOREIGN_KEY_CONSTRAINT',
      message: 'Operation blocked by relational integrity rule.',
    });
  }

  if (err && (err.name === 'JsonWebTokenError' || err.name === 'TokenExpiredError')) {
    return res.status(401).json({
      success: false,
      code: 'INVALID_TOKEN',
      message: 'Session token is invalid or expired.',
    });
  }

  if (err && err.type === 'entity.parse.failed') {
    return res.status(400).json({
      success: false,
      code: 'INVALID_JSON',
      message: 'Malformed JSON request body.',
    });
  }

  const statusCode = err?.statusCode || err?.status || 500;
  if (statusCode >= 500) {
    console.error('[SERVER_ERROR]', err);
  }

  return res.status(statusCode).json({
    success: false,
    code: err?.code || 'INTERNAL_SERVER_ERROR',
    message: statusCode >= 500 ? 'Internal server error.' : err?.message || 'Request failed.',
  });
}

module.exports = { AppError, notFound, errorHandler };
