/**
 * Authentication logic.
 *
 * Two tokens:
 *  - ACCESS token  : short-lived JWT (15 min), sent in the Authorization header.
 *                    Stateless: the server verifies the signature, no database lookup.
 *  - REFRESH token : long-lived JWT (7 days), stored in an httpOnly cookie.
 *                    Only a SHA-256 hash is kept server-side, per session, so it can be
 *                    revoked and ROTATED on every use. Reusing an old one = theft signal.
 */
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { createHash, randomUUID } from 'node:crypto';
import AppError from '../utils/AppError.js';
import { toPublic } from '../store/userStore.js';

const sha256 = (text) => createHash('sha256').update(text).digest('hex');
const MAX_SESSIONS = 5; // devices per user

export function createAuthService({ store, config }) {
  // Compared against when the email does not exist, so "unknown email" and
  // "wrong password" take about the same time (prevents user enumeration by timing).
  const dummyHash = bcrypt.hashSync('not-a-real-password', config.bcryptRounds);

  const signAccess = (user) =>
    jwt.sign({ role: user.role }, config.accessSecret, { subject: user.id, expiresIn: config.accessTtl });

  const signRefresh = (userId, sessionId) =>
    jwt.sign({ sid: sessionId }, config.refreshSecret, {
      subject: userId,
      expiresIn: `${config.refreshTtlDays}d`,
      jwtid: randomUUID(), // makes every refresh token unique, so every hash is unique too
    });

  const refreshExpiry = () => new Date(Date.now() + config.refreshTtlDays * 86_400_000).toISOString();

  function startSession(user) {
    const now = Date.now();
    user.sessions = user.sessions.filter((s) => new Date(s.expiresAt).getTime() > now); // drop expired
    const sessionId = randomUUID();
    const refreshToken = signRefresh(user.id, sessionId);
    user.sessions.push({ id: sessionId, tokenHash: sha256(refreshToken), createdAt: new Date().toISOString(), expiresAt: refreshExpiry() });
    if (user.sessions.length > MAX_SESSIONS) user.sessions = user.sessions.slice(-MAX_SESSIONS);
    store.save();
    return refreshToken;
  }

  function readRefreshToken(token) {
    try {
      return jwt.verify(token, config.refreshSecret);
    } catch {
      throw new AppError('Invalid or expired refresh token', 401);
    }
  }

  return {
    /** Public sign-up always creates a normal "user". Only trusted code may pass a role. */
    async register({ email, name, password }, { role = 'user' } = {}) {
      if (store.findByEmail(email)) throw new AppError('Email is already registered', 409);
      const passwordHash = await bcrypt.hash(password, config.bcryptRounds);
      return toPublic(store.create({ email, name, passwordHash, role }));
    },

    async login({ email, password }) {
      const user = store.findByEmail(email);
      const valid = await bcrypt.compare(password, user ? user.passwordHash : dummyHash);
      if (!user || !valid) throw new AppError('Invalid email or password', 401); // same message for both cases

      return { user: toPublic(user), accessToken: signAccess(user), refreshToken: startSession(user) };
    },

    /** Swap a valid refresh token for a new access token AND a new refresh token. */
    async refresh(refreshToken) {
      if (!refreshToken) throw new AppError('Refresh token missing', 401);
      const payload = readRefreshToken(refreshToken);

      const user = store.findById(payload.sub);
      const session = user?.sessions.find((s) => s.id === payload.sid);
      if (!user || !session) throw new AppError('Session not found, please log in again', 401);

      if (session.tokenHash !== sha256(refreshToken)) {
        // A token that was already rotated is being used again: it was probably stolen.
        user.sessions = []; // log the user out everywhere
        store.save();
        throw new AppError('Refresh token reuse detected, please log in again', 401);
      }

      const newRefreshToken = signRefresh(user.id, session.id);
      session.tokenHash = sha256(newRefreshToken);
      session.expiresAt = refreshExpiry();
      store.save();

      return { user: toPublic(user), accessToken: signAccess(user), refreshToken: newRefreshToken };
    },

    logout(refreshToken) {
      try {
        const payload = jwt.verify(refreshToken, config.refreshSecret);
        const user = store.findById(payload.sub);
        if (user) {
          user.sessions = user.sessions.filter((s) => s.id !== payload.sid);
          store.save();
        }
      } catch {
        /* an invalid token means there is nothing to revoke */
      }
    },

    logoutAll(userId) {
      const user = store.findById(userId);
      if (user) {
        user.sessions = [];
        store.save();
      }
    },

    /** Used by the authenticate middleware. Throws if the token is bad or expired. */
    verifyAccessToken(token) {
      const payload = jwt.verify(token, config.accessSecret);
      return { id: payload.sub, role: payload.role };
    },
  };
}
