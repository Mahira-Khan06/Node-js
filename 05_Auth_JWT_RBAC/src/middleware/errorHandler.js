export function notFound(req, res, next) {
  res.status(404).json({ error: { message: `Cannot ${req.method} ${req.originalUrl}` } });
}

export function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);

  const status = err.type === 'entity.parse.failed' ? 400 : err.status || 500;
  if (status >= 500) console.error(err);

  res.status(status).json({
    error: {
      message: status >= 500 ? 'Internal Server Error' : err.type === 'entity.parse.failed' ? 'Invalid JSON in request body' : err.message,
      ...(err.details && { details: err.details }),
    },
  });
}
