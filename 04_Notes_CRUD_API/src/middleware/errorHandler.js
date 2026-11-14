export default function errorHandler(err, req, res, next) {
  // express.json() throws this when the body is not valid JSON
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: { message: 'Invalid JSON in request body' } });
  }

  const status = err.statusCode || err.status || 500;
  const isClientError = status >= 400 && status < 500;

  if (!isClientError) console.error(err);

  const payload = {
    message: isClientError ? err.message : 'Internal Server Error',
  };
  if (err.details) payload.details = err.details;
  if (!isClientError && process.env.NODE_ENV !== 'production') payload.stack = err.stack;

  res.status(status).json({ error: payload });
}
