import { timingSafeEqual } from 'node:crypto';
import express from 'express';
import { HttpError } from './inventory.js';
import { verifyToken, JwtError } from './jwt.js';

const same = (a, b) => {
  const [x, y] = [Buffer.from(String(a ?? '')), Buffer.from(String(b))];
  return x.length === y.length && timingSafeEqual(x, y);
};

export function createApp({ inventory, jwtSecret, internalKey }) {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '20kb' }));

  // The user's token is verified HERE, locally, with the shared secret: no call to the auth service per request.
  const requireAdmin = (req, res, next) => {
    const token = (req.headers.authorization ?? '').replace(/^Bearer /, '');
    const claims = verifyToken(token, jwtSecret); // throws JwtError -> 401
    if (claims.role !== 'admin') throw new HttpError(403, 'Admin access required');
    next();
  };

  // Service-to-service calls carry a secret key. nginx has no route to /internal, so it is also unreachable from outside.
  const requireInternal = (req, res, next) =>
    same(req.headers['x-internal-key'], internalKey) ? next() : next(new HttpError(401, 'Internal endpoint'));

  app.get('/health', (req, res) => res.json({ status: 'ok', service: 'product' }));

  app.get('/products', (req, res) => res.json({ data: inventory.list() }));
  app.get('/products/:id', (req, res) => res.json(inventory.get(req.params.id)));
  app.post('/products', requireAdmin, (req, res) => res.status(201).json(inventory.create(req.body ?? {})));

  app.post('/internal/reserve', requireInternal, (req, res) => res.json(inventory.reserve(req.body?.orderId, req.body?.items)));
  app.post('/internal/release', requireInternal, (req, res) => res.json({ released: inventory.release(req.body?.orderId) }));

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
