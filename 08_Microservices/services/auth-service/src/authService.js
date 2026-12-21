import { randomUUID } from 'node:crypto';
import { hashPassword, verifyPassword } from './password.js';
import { signToken, verifyToken } from './jwt.js';

export class HttpError extends Error {
  constructor(status, message, details) { super(message); this.status = status; this.details = details; }
}

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export function createAuthService({ jwtSecret, tokenTtlSec = 3600, now = Date.now }) {
  const users = new Map(); // email -> user
  const publicUser = ({ id, email, name, role }) => ({ id, email, name, role });
  // Compared against when the email is unknown, so timing does not reveal which emails exist
  const dummyHash = hashPassword('dummy-password-for-timing');

  const issue = (user) => signToken({ sub: user.id, role: user.role, email: user.email }, jwtSecret, { expiresInSec: tokenTtlSec, now });

  return {
    async register({ email, password, name }, { role = 'user' } = {}) {
      const errors = [];
      if (typeof email !== 'string' || !EMAIL.test(email.trim())) errors.push('A valid email is required');
      if (typeof password !== 'string' || password.length < 8 || password.length > 128) errors.push('Password must be 8-128 characters');
      if (errors.length) throw new HttpError(400, 'Validation failed', errors);

      const key = email.trim().toLowerCase();
      if (users.has(key)) throw new HttpError(409, 'Email is already registered');
      const user = { id: randomUUID(), email: key, name: typeof name === 'string' ? name.trim().slice(0, 60) : '', role, passwordHash: await hashPassword(password) };
      users.set(key, user);
      return publicUser(user);
    },

    async login({ email, password }) {
      const user = typeof email === 'string' ? users.get(email.trim().toLowerCase()) : undefined;
      const ok = await verifyPassword(String(password ?? ''), user ? user.passwordHash : await dummyHash);
      if (!user || !ok) throw new HttpError(401, 'Invalid email or password');
      return { token: issue(user), user: publicUser(user), expiresInSec: tokenTtlSec };
    },

    me(bearer) {
      const claims = verifyToken(bearer, jwtSecret, { now });
      const user = [...users.values()].find((u) => u.id === claims.sub);
      if (!user) throw new HttpError(404, 'User not found');
      return publicUser(user);
    },
  };
}
