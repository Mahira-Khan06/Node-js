import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { UserStore, toPublic } from '../src/store/userStore.js';

const sample = { email: ' Ada@Example.com ', name: ' Ada ', passwordHash: 'hash' };

test('create normalises email and name, defaults to role "user"', () => {
  const store = new UserStore();
  const user = store.create(sample);
  assert.equal(user.email, 'ada@example.com');
  assert.equal(user.name, 'Ada');
  assert.equal(user.role, 'user');
  assert.deepEqual(user.sessions, []);
  assert.ok(user.id);
});

test('duplicate emails (any casing) are rejected with 409', () => {
  const store = new UserStore();
  store.create(sample);
  assert.throws(() => store.create({ ...sample, email: 'ADA@example.com' }), (e) => e.status === 409);
});

test('unknown roles are rejected', () => {
  assert.throws(() => new UserStore().create({ ...sample, role: 'superuser' }), (e) => e.status === 400);
});

test('findByEmail, update, remove, and 404s', () => {
  const store = new UserStore();
  const user = store.create(sample);
  assert.equal(store.findByEmail('ADA@example.com').id, user.id);
  assert.equal(store.update(user.id, { role: 'admin' }).role, 'admin');
  store.remove(user.id);
  assert.equal(store.findById(user.id), null);
  assert.throws(() => store.update('missing', {}), (e) => e.status === 404);
  assert.throws(() => store.remove('missing'), (e) => e.status === 404);
});

test('toPublic never exposes the hash or sessions', () => {
  const user = new UserStore().create(sample);
  assert.deepEqual(Object.keys(toPublic(user)).sort(), ['createdAt', 'email', 'id', 'name', 'role']);
});

test('data persists to disk and can be reloaded', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'userstore-'));
  const file = path.join(dir, 'nested', 'users.json');
  const first = new UserStore(file);
  const created = first.create(sample);

  const second = new UserStore(file);
  assert.equal(second.findById(created.id).email, 'ada@example.com');
  assert.equal(fs.existsSync(`${file}.tmp`), false); // temp file was renamed away
  fs.rmSync(dir, { recursive: true });
});
