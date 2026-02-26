import logger, { generateCorrelationId } from '../lib/logger.js';

export function requestLogger(req, res, next) {
  const correlationId = req.headers['x-correlation-id'] || generateCorrelationId();
  req.correlationId = correlationId;
  res.setHeader('X-Correlation-ID', correlationId);

  const start = Date.now();

  // Log request
  logger.info(`→ ${req.method} ${req.originalUrl}`, {
    correlationId,
    method: req.method,
    url: req.originalUrl,
    ip: req.ip,
    userAgent: req.headers['user-agent']?.substring(0, 100),
    userId: req.user?.id,
  });

  // Log response on finish
  const originalEnd = res.end;
  res.end = function(...args) {
    const duration = Date.now() - start;
    const level = res.statusCode >= 400 ? 'warn' : 'info';

    logger[level](`← ${req.method} ${req.originalUrl} ${res.statusCode} (${duration}ms)`, {
      correlationId,
      method: req.method,
      url: req.originalUrl,
      statusCode: res.statusCode,
      duration,
      userId: req.user?.id,
    });

    originalEnd.apply(res, args);
  };

  next();
}
