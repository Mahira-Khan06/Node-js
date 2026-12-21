import express from 'express';
import { HttpError } from './authService.js';
import { JwtError } from './jwt.js';

export function createApp({ auth }) {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '10kb' }));

  app.get('/health', (req, res) => res.json({ status: 'ok', service: 'auth' }));
  app.post('/register', async (req, res) => res.status(201).json({ user: await auth.register(req.body ?? {}) })); // always role "user"
  app.post('/login', async (req, res) => res.json(await auth.login(req.body ?? {})));
  app.get('/me', (req, res) => res.json({ user: auth.me((req.headers.authorization ?? '').replace(/^Bearer /, '')) }));

  app.use((req, res) => res.status(404).json({ error: { message: `Cannot ${req.method} ${req.originalUrl}` } }));
  app.use((err, req, res, next) => {
    if (res.headersSent) return next(err);
    if (err instanceof JwtError) return res.status(401).json({ error: { message: err.message } });
    const status = err.type === 'entity.parse.failed' ? 400 : err.status || 500;
    if (status >= 500) console.error(err);
    res.status(status).json({ error: { message: status >= 500 ? 'Internal Server Error' : err.message, ...(err.details && { details: err.details }) } });
  });
  return app;
}
