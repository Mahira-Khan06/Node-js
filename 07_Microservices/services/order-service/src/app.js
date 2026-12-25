import express from 'express';
import { HttpError } from './errors.js';
import { verifyToken, JwtError } from './jwt.js';

export function createApp({ orders, jwtSecret }) {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '20kb' }));
  const authenticate = (req, res, next) => {
    const token = (req.headers.authorization ?? '').replace(/^Bearer /, '');
    const claims = verifyToken(token, jwtSecret); // throws JwtError -> 401
    req.user = { id: claims.sub, role: claims.role };
    next();
  };

  app.get('/health', (req, res) => res.json({ status: 'ok', service: 'orders' }));

  app.post('/orders', authenticate, async (req, res) => {
    const order = await orders.create(req.user, req.body?.items);
    res.status(201).location(`/orders/${order.id}`).json(order);
  });
  app.get('/orders', authenticate, (req, res) => res.json({ data: orders.list(req.user.id) }));
  app.get('/orders/:id', authenticate, (req, res) => res.json(orders.get(req.params.id, req.user)));
  app.post('/orders/:id/cancel', authenticate, async (req, res) => res.json(await orders.cancel(req.params.id, req.user)));

  app.use((req, res) => res.status(404).json({ error: { message: `Cannot ${req.method} ${req.originalUrl}` } }));
  app.use((err, req, res, next) => {
    if (res.headersSent) return next(err);
    if (err instanceof JwtError) return res.status(401).json({ error: { message: err.message } });
    const status = err.type === 'entity.parse.failed' ? 400 : err.status || 500;
    if (status >= 500 && status !== 503) console.error(err);
    if (status === 503) res.setHeader('Retry-After', '5');
    res.status(status).json({ error: { message: status === 500 ? 'Internal Server Error' : err.message, ...(err.details && { details: err.details }) } });
  });
  return app;
}
