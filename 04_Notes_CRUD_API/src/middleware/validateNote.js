import AppError from '../utils/AppError.js';

export function validateNote({ partial = false } = {}) {
  return (req, res, next) => {
    const body = req.body;

    if (body === undefined || body === null || typeof body !== 'object' || Array.isArray(body)) {
      return next(new AppError('Request body must be a JSON object', 400));
    }

    const errors = [];
    const clean = {};

    if (!partial || 'title' in body) {
      if (typeof body.title !== 'string' || body.title.trim().length === 0) {
        errors.push({ field: 'title', message: 'title is required and must be a non-empty string' });
      } else if (body.title.trim().length > 100) {
        errors.push({ field: 'title', message: 'title must be at most 100 characters' });
      } else {
        clean.title = body.title.trim();
      }
    }

    if ('content' in body) {
      if (typeof body.content !== 'string') {
        errors.push({ field: 'content', message: 'content must be a string' });
      } else if (body.content.length > 5000) {
        errors.push({ field: 'content', message: 'content must be at most 5000 characters' });
      } else {
        clean.content = body.content;
      }
    }

    if ('tags' in body) {
      const validTags =
        Array.isArray(body.tags) &&
        body.tags.length <= 10 &&
        body.tags.every((t) => typeof t === 'string' && t.trim().length > 0);
      if (!validTags) {
        errors.push({ field: 'tags', message: 'tags must be an array of up to 10 non-empty strings' });
      } else {
        clean.tags = body.tags.map((t) => t.trim());
      }
    }

    if (partial && errors.length === 0 && Object.keys(clean).length === 0) {
      errors.push({ field: 'body', message: 'send at least one of: title, content, tags' });
    }

    if (errors.length > 0) {
      return next(new AppError('Validation failed', 400, errors));
    }

    req.validated = clean;
    next();
  };
}
