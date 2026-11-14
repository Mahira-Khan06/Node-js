import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import app from '../src/app.js';
import * as notesService from '../src/services/notes.service.js';

process.env.NODE_ENV = 'test';

let server;
let base;

before(async () => {
  await new Promise((resolve) => {
    server = app.listen(0, resolve); // port 0 = pick any free port
  });
  base = `http://localhost:${server.address().port}`;
});

after(() => server.close());
beforeEach(() => notesService._reset());

const json = (method, path, body) =>
  fetch(base + path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

test('GET /health -> 200', async () => {
  const res = await fetch(`${base}/health`);
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { status: 'ok' });
});

test('POST /api/notes -> 201 with Location header', async () => {
  const res = await json('POST', '/api/notes', { title: 'First', tags: ['a'] });
  assert.equal(res.status, 201);
  const note = await res.json();
  assert.equal(res.headers.get('location'), `/api/notes/${note.id}`);
  assert.equal(note.title, 'First');
});

test('POST with invalid body -> 400 with details', async () => {
  const res = await json('POST', '/api/notes', { content: 'no title' });
  assert.equal(res.status, 400);
  const body = await res.json();
  assert.equal(body.error.message, 'Validation failed');
  assert.equal(body.error.details[0].field, 'title');
});

test('POST with broken JSON -> 400', async () => {
  const res = await fetch(`${base}/api/notes`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{oops',
  });
  assert.equal(res.status, 400);
});

test('GET /api/notes/:id -> 200, unknown id -> 404', async () => {
  const created = await (await json('POST', '/api/notes', { title: 'Find me' })).json();

  const ok = await fetch(`${base}/api/notes/${created.id}`);
  assert.equal(ok.status, 200);

  const missing = await fetch(`${base}/api/notes/does-not-exist`);
  assert.equal(missing.status, 404);
});

test('PATCH changes only the sent fields; empty PATCH -> 400', async () => {
  const created = await (await json('POST', '/api/notes', { title: 'Old', content: 'keep' })).json();

  const res = await json('PATCH', `/api/notes/${created.id}`, { title: 'New' });
  const updated = await res.json();
  assert.equal(res.status, 200);
  assert.equal(updated.title, 'New');
  assert.equal(updated.content, 'keep');

  const empty = await json('PATCH', `/api/notes/${created.id}`, {});
  assert.equal(empty.status, 400);
});

test('DELETE -> 204, then GET -> 404', async () => {
  const created = await (await json('POST', '/api/notes', { title: 'Bye' })).json();
  const del = await fetch(`${base}/api/notes/${created.id}`, { method: 'DELETE' });
  assert.equal(del.status, 204);
  const after = await fetch(`${base}/api/notes/${created.id}`);
  assert.equal(after.status, 404);
});

test('GET /api/notes supports search and pagination', async () => {
  for (const title of ['Alpha', 'Beta', 'Gamma']) await json('POST', '/api/notes', { title });

  const search = await (await fetch(`${base}/api/notes?search=gam`)).json();
  assert.equal(search.data.length, 1);

  const page = await (await fetch(`${base}/api/notes?limit=2&page=2&sort=title`)).json();
  assert.equal(page.data.length, 1);
  assert.equal(page.meta.totalPages, 2);
});

test('unknown route -> 404 JSON', async () => {
  const res = await fetch(`${base}/api/unknown`);
  assert.equal(res.status, 404);
  const body = await res.json();
  assert.match(body.error.message, /Route not found/);
});
