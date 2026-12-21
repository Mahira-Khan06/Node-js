import AppError from '../utils/AppError.js';

/** Reads "Authorization: Bearer <token>", verifies it, and sets req.user = { id, role }. */
export function createAuthenticate(authService) {
  return (req, res, next) => {
    const header = req.headers.authorization ?? '';
    const [scheme, token] = header.split(' ');
    if (scheme !== 'Bearer' || !token) return next(new AppError('Missing Bearer token', 401));

    try {
      req.user = authService.verifyAccessToken(token);
      next();
    } catch (err) {
      const expired = err.name === 'TokenExpiredError';
      next(new AppError(expired ? 'Access token expired' : 'Invalid access token', 401, expired ? { code: 'TOKEN_EXPIRED' } : undefined));
    }
  };
}
