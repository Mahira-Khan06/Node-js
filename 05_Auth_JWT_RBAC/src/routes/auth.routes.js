import { Router } from 'express';
import AppError from '../utils/AppError.js';
import { validateRegister, validateLogin } from '../validators.js';
import loginLimiter from '../middleware/loginLimiter.js';

export function createAuthRouter({ authService, authenticate, config }) {
  const router = Router();

  // The refresh token lives in an httpOnly cookie: JavaScript in the browser cannot read it (XSS-safe),
  // sameSite=strict stops other sites from sending it (CSRF), and path=/auth means it is only
  // attached to requests to /auth/*, never to normal API calls.
  const cookieOptions = {
    httpOnly: true,
    secure: config.isProd,
    sameSite: 'strict',
    path: '/auth',
    maxAge: config.refreshTtlDays * 86_400_000,
  };
  const setRefreshCookie = (res, token) => res.cookie('refreshToken', token, cookieOptions);

  router.post('/register', async (req, res) => {
    const { errors, value } = validateRegister(req.body);
    if (errors.length) throw new AppError('Validation failed', 400, errors);
    const user = await authService.register(value); // role is always "user" here
    res.status(201).json({ user });
  });

  router.post('/login', loginLimiter(), async (req, res) => {
    const { errors, value } = validateLogin(req.body);
    if (errors.length) throw new AppError('Validation failed', 400, errors);
    const { user, accessToken, refreshToken } = await authService.login(value);
    setRefreshCookie(res, refreshToken);
    res.json({ user, accessToken });
  });

  router.post('/refresh', async (req, res) => {
    const { user, accessToken, refreshToken } = await authService.refresh(req.cookies?.refreshToken);
    setRefreshCookie(res, refreshToken); // rotation: the old cookie value is now useless
    res.json({ user, accessToken });
  });

  router.post('/logout', (req, res) => {
    if (req.cookies?.refreshToken) authService.logout(req.cookies.refreshToken);
    res.clearCookie('refreshToken', { path: '/auth' });
    res.status(204).end();
  });

  router.post('/logout-all', authenticate, (req, res) => {
    authService.logoutAll(req.user.id);
    res.clearCookie('refreshToken', { path: '/auth' });
    res.status(204).end();
  });

  return router;
}
