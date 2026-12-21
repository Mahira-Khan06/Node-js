import { Router } from 'express';
import AppError from '../utils/AppError.js';
import authorize from '../middleware/authorize.js';
import { ROLES, toPublic } from '../store/userStore.js';

export function createUsersRouter({ store, authenticate }) {
  const router = Router();
  router.use(authenticate); // every route below needs a valid access token

  // Any logged-in user
  router.get('/me', (req, res) => {
    const user = store.findById(req.user.id);
    if (!user) throw new AppError('User no longer exists', 404);
    res.json({ user: toPublic(user) });
  });

  // Admin only
  router.get('/', authorize('admin'), (req, res) => {
    res.json({ data: store.list().map(toPublic) });
  });

  router.patch('/:id/role', authorize('admin'), (req, res) => {
    const { role } = req.body ?? {};
    if (!ROLES.includes(role)) throw new AppError(`role must be one of: ${ROLES.join(', ')}`, 400);
    if (req.params.id === req.user.id) throw new AppError('You cannot change your own role', 400); // avoids locking out the last admin
    const user = store.update(req.params.id, { role });
    res.json({ user: toPublic(user) });
  });

  router.delete('/:id', authorize('admin'), (req, res) => {
    if (req.params.id === req.user.id) throw new AppError('You cannot delete your own account here', 400);
    store.remove(req.params.id);
    res.status(204).end();
  });

  return router;
}
