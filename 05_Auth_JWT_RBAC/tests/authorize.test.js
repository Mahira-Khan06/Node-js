import { test } from 'node:test';
import assert from 'node:assert/strict';
import authorize from '../src/middleware/authorize.js';
import loginLimiter from '../src/middleware/loginLimiter.js';
import { validateRegister, validateLogin } from '../src/validators.js';

const run = (mw, req) => {
  let arg = 'not-called';
  const headers = {};
  mw(req, { setHeader: (k, v) => (headers[k] = v) }, (a) => (arg = a));
  return { arg, headers };
};

test('authorize: no user -> 401, wrong role -> 403, right role -> next()', () => {
  const mw = authorize('moderator', 'admin');
  assert.equal(run(mw, {}).arg.status, 401);
  assert.equal(run(mw, { user: { role: 'user' } }).arg.status, 403);
  assert.equal(run(mw, { user: { role: 'moderator' } }).arg, undefined);
  assert.equal(run(mw, { user: { role: 'admin' } }).arg, undefined);
});

test('loginLimiter blocks after max attempts and resets after the window', () => {
  let t = 0;
  const mw = loginLimiter({ max: 2, windowMs: 1000, now: () => t });
  assert.equal(run(mw, { ip: '1.1.1.1' }).arg, undefined);
  assert.equal(run(mw, { ip: '1.1.1.1' }).arg, undefined);
  const blocked = run(mw, { ip: '1.1.1.1' });
  assert.equal(blocked.arg.status, 429);
  assert.equal(blocked.headers['Retry-After'], 1);
  assert.equal(run(mw, { ip: '2.2.2.2' }).arg, undefined); // other IPs are unaffected
  t = 1500;
  assert.equal(run(mw, { ip: '1.1.1.1' }).arg, undefined);
});

test('validateRegister enforces email, name and password rules', () => {
  assert.equal(validateRegister({ email: 'a@b.co', name: 'Ada', password: 'abcdefg1' }).errors.length, 0);
  const fields = (body) => validateRegister(body).errors.map((e) => e.field);
  assert.deepEqual(fields({}), ['email', 'name', 'password']);
  assert.deepEqual(fields({ email: 'nope', name: 'A', password: 'short' }), ['email', 'name', 'password']);
  assert.deepEqual(fields({ email: 'a@b.co', name: 'Ada', password: 'onlyletters' }), ['password']);
  assert.deepEqual(fields({ email: 'a@b.co', name: 'Ada', password: 'a1'.repeat(40) }), ['password']); // > 72 chars
  assert.deepEqual(fields({ email: ['a@b.co'], name: 'Ada', password: 'abcdefg1' }), ['email']); // wrong type
});

test('validateLogin needs both fields', () => {
  assert.equal(validateLogin({ email: 'a@b.co', password: 'x' }).errors.length, 0);
  assert.equal(validateLogin({}).errors.length, 2);
});
