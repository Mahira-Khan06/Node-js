import express from 'express';
import cookieParser from 'cookie-parser';
import { config as defaultConfig } from './config.js';
import { UserStore } from './store/userStore.js';
import { createAuthService } from './services/auth.service.js';
import { createAuthenticate } from './middleware/authenticate.js';
import authorize from './middleware/authorize.js';
import { createAuthRouter } from './routes/auth.routes.js';
import { createUsersRouter } from './routes/users.routes.js';
import { notFound, errorHandler } from './middleware/errorHandler.js';

export function createApp({ store = new UserStore(defaultConfig.dataFile), config = defaultConfig } = {}) {
  const authService = createAuthService({ store, config });
  const authenticate = createAuthenticate(authService);

  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1); // so req.ip is right behind a reverse proxy; remove if you are not behind one
  app.use(express.json({ limit: '10kb' }));
  app.use(cookieParser());

  app.get('/health', (req, res) => res.json({ status: 'ok' }));
  app.use('/auth', createAuthRouter({ authService, authenticate, config }));
  app.use('/users', createUsersRouter({ store, authenticate }));

  // Role-protected example routes
  app.get('/moderation/queue', authenticate, authorize('moderator', 'admin'), (req, res) => {
    res.json({ message: 'Items waiting for review', viewer: req.user });
  });
  app.get('/admin/stats', authenticate, authorize('admin'), (req, res) => {
    res.json({ users: store.list().length });
  });

  app.use(notFound);
  app.use(errorHandler);

  return { app, authService, store };
}
