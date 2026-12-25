import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createAuthService } from '../src/authService.js';
import { hashPassword, verifyPassword } from '../src/password.js';
import { signToken, verifyToken, JwtError } from '../src/jwt.js';

const SECRET = 'test-secret';
const code = (fn) => { try { fn(); } catch (e) { return e.code; } return 'NO_ERROR'; };

test('passwords: hashes are salted and verify correctly', async () => {
  const a = await hashPassword('Password123');
  const b = await hashPassword('Password123');
  assert.notEqual(a, b); // different salt each time
  assert.match(a, /^scrypt\$16384\$/);
  assert.equal(await verifyPassword('Password123', a), true);
  assert.equal(await verifyPassword('wrong', a), false);
  assert.equal(await verifyPassword('x', 'garbage'), false);
});

test('jwt: sign and verify round trip', () => {
  const token = signToken({ sub: '1', role: 'user' }, SECRET, { now: () => 1_000_000 });
  const claims = verifyToken(token, SECRET, { now: () => 1_000_000 });
  assert.equal(claims.sub, '1');
  assert.equal(claims.exp - claims.iat, 3600);
});

test('jwt: rejects tampering, wrong secret, expiry, malformed input and alg "none"', () => {
  const now = () => 1_000_000;
  const token = signToken({ sub: '1', role: 'user' }, SECRET, { now, expiresInSec: 60 });
  const [h, , s] = token.split('.');

  const forgedPayload = Buffer.from(JSON.stringify({ sub: '1', role: 'admin', exp: 9_999_999_999 })).toString('base64url');
  assert.equal(code(() => verifyToken(`${h}.${forgedPayload}.${s}`, SECRET, { now })), 'BAD_SIGNATURE'); // privilege escalation attempt
  assert.equal(code(() => verifyToken(token, 'other-secret', { now })), 'BAD_SIGNATURE');
  assert.equal(code(() => verifyToken(token, SECRET, { now: () => 1_000_000 + 61_000 })), 'EXPIRED');
  assert.equal(code(() => verifyToken('not.a.jwt', SECRET)), 'MALFORMED');
  assert.equal(code(() => verifyToken(undefined, SECRET)), 'MALFORMED');

  const none = `${Buffer.from('{"alg":"none"}').toString('base64url')}.${Buffer.from('{"sub":"1","exp":9999999999}').toString('base64url')}.`;
  assert.equal(code(() => verifyToken(none, SECRET)), 'BAD_ALG'); // the classic "alg: none" attack
  assert.ok(new JwtError('x', 'y') instanceof Error);
});

test('register validates, normalises email, rejects duplicates, never returns the hash', async () => {
  const auth = createAuthService({ jwtSecret: SECRET });
  const user = await auth.register({ email: ' Ada@Example.com ', password: 'Password123', name: ' Ada ' });
  assert.deepEqual(Object.keys(user).sort(), ['email', 'id', 'name', 'role']);
  assert.equal(user.email, 'ada@example.com');
  assert.equal(user.role, 'user');
  await assert.rejects(auth.register({ email: 'ADA@example.com', password: 'Password123' }), (e) => e.status === 409);
  await assert.rejects(auth.register({ email: 'nope', password: 'short' }), (e) => e.status === 400 && e.details.length === 2);
});

test('login returns a token whose claims other services can rely on; errors do not reveal which part was wrong', async () => {
  const auth = createAuthService({ jwtSecret: SECRET });
  await auth.register({ email: 'admin@x.co', password: 'Password123' }, { role: 'admin' });

  const { token, user } = await auth.login({ email: 'ADMIN@x.co', password: 'Password123' });
  const claims = verifyToken(token, SECRET);
  assert.deepEqual([claims.sub, claims.role, claims.email], [user.id, 'admin', 'admin@x.co']);

  const wrongPassword = await auth.login({ email: 'admin@x.co', password: 'nope' }).catch((e) => e);
  const unknownEmail = await auth.login({ email: 'who@x.co', password: 'nope' }).catch((e) => e);
  assert.equal(wrongPassword.status, 401);
  assert.equal(wrongPassword.message, unknownEmail.message);
  await assert.rejects(auth.login({}), (e) => e.status === 401);
});

test('me() returns the profile for a valid token and rejects bad ones', async () => {
  const auth = createAuthService({ jwtSecret: SECRET });
  await auth.register({ email: 'a@b.co', password: 'Password123', name: 'A' });
  const { token } = await auth.login({ email: 'a@b.co', password: 'Password123' });
  assert.equal(auth.me(token).email, 'a@b.co');
  assert.throws(() => auth.me('garbage'), JwtError);
});
