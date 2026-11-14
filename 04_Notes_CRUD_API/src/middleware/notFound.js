import AppError from '../utils/AppError.js';

// Runs only if no route above matched
export default function notFound(req, res, next) {
  next(new AppError(`Route not found: ${req.method} ${req.originalUrl}`, 404));
}
