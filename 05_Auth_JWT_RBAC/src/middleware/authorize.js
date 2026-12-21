import AppError from '../utils/AppError.js';

/**
 * Role check. Use AFTER authenticate:
 *   router.get('/admin-only', authenticate, authorize('admin'), handler)
 *   router.get('/staff',      authenticate, authorize('moderator', 'admin'), handler)
 *
 * 401 = "who are you?"   403 = "I know who you are, but you may not do this."
 */
export default function authorize(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) return next(new AppError('Authentication required', 401));
    if (!allowedRoles.includes(req.user.role)) {
      return next(new AppError('You do not have permission to do this', 403));
    }
    next();
  };
}
