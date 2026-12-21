// Needs `npm install` (bcryptjs, jsonwebtoken). Run: npm test
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { UserStore } from '../src/store/userStore.js';
import { createAuthService } from '../src/services/auth.service.js';

const config = { accessSecret: 'a', refreshSecret: 'r', accessTtl: '15m', refreshTtlDays: 7, bcryptRounds: 4 };
const creds = { email: 'ada@example.com', name: 'Ada', password: 'Password123' };

let store;
let auth;
beforeEach(() => {
  store = new UserStore();
  auth = createAuthService({ store, config });
});

test('register hides the hash and defaults to role "user"', async () => {
  const user = await auth.register(creds);
  assert.equal(user.role, 'user');
  assert.equal(user.passwordHash, undefined);
  assert.notEqual(store.findByEmail(creds.email).passwordHash, creds.password); // stored hashed
  await assert.rejects(auth.register(creds), (e) => e.status === 409);
});

test('login returns tokens; the access token carries id and role', async () => {
  await auth.register(creds);
  const { accessToken, refreshToken, user } = await auth.login(creds);
  assert.ok(refreshToken);
  assert.deepEqual(auth.verifyAccessToken(accessToken), { id: user.id, role: 'user' });
});

test('wrong password and unknown email give the same 401 message', async () => {
  await auth.register(creds);
  const wrong = await auth.login({ ...creds, password: 'nope' }).catch((e) => e);
  const unknown = await auth.login({ email: 'who@example.com', password: 'x' }).catch((e) => e);
  assert.equal(wrong.status, 401);
  assert.equal(unknown.status, 401);
  assert.equal(wrong.message, unknown.message);
});

test('refresh rotates the token; the old one is rejected and kills all sessions', async () => {
  await auth.register(creds);
  const first = await auth.login(creds);

  const second = await auth.refresh(first.refreshToken);
  assert.notEqual(second.refreshToken, first.refreshToken);
  assert.ok(second.accessToken);

  // Re-using the OLD token looks like theft: everything is revoked
  await assert.rejects(auth.refresh(first.refreshToken), /reuse detected/);
  await assert.rejects(auth.refresh(second.refreshToken), (e) => e.status === 401);
});

test('logout revokes only that session', async () => {
  await auth.register(creds);
  const phone = await auth.login(creds);
  const laptop = await auth.login(creds);

  auth.logout(phone.refreshToken);
  await assert.rejects(auth.refresh(phone.refreshToken), (e) => e.status === 401);
  await assert.doesNotReject(auth.refresh(laptop.refreshToken));
});

test('logoutAll revokes every session', async () => {
  const user = await auth.register(creds);
  const a = await auth.login(creds);
  const b = await auth.login(creds);
  auth.logoutAll(user.id);
  await assert.rejects(auth.refresh(a.refreshToken));
  await assert.rejects(auth.refresh(b.refreshToken));
});

test('garbage tokens are rejected', async () => {
  await assert.rejects(auth.refresh('garbage'), (e) => e.status === 401);
  await assert.rejects(auth.refresh(undefined), (e) => e.status === 401);
  assert.throws(() => auth.verifyAccessToken('garbage'));
});

test('sessions are capped at 5 devices', async () => {
  await auth.register(creds);
  for (let i = 0; i < 7; i++) await auth.login(creds);
  assert.equal(store.findByEmail(creds.email).sessions.length, 5);
});
