import AppError from '../utils/AppError.js';

/** Slows down password guessing: max 10 login attempts per IP per 15 minutes (in memory). */
export default function loginLimiter({ windowMs = 15 * 60_000, max = 10, now = Date.now } = {}) {
  const hits = new Map();
  return (req, res, next) => {
    const time = now();
    for (const [key, entry] of hits) if (entry.resetAt <= time) hits.delete(key);

    const entry = hits.get(req.ip) ?? { count: 0, resetAt: time + windowMs };
    entry.count++;
    hits.set(req.ip, entry);

    if (entry.count > max) {
      res.setHeader('Retry-After', Math.ceil((entry.resetAt - time) / 1000));
      return next(new AppError('Too many login attempts, try again later', 429));
    }
    next();
  };
}
