import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import * as notes from '../src/services/notes.service.js';

beforeEach(() => notes._reset());

test('create returns a note with id and timestamps', () => {
  const note = notes.create({ title: 'Hello' });
  assert.equal(note.title, 'Hello');
  assert.equal(note.content, '');
  assert.deepEqual(note.tags, []);
  assert.ok(note.id);
  assert.ok(note.createdAt);
});

test('getById throws a 404 AppError for an unknown id', () => {
  assert.throws(() => notes.getById('nope'), (err) => err.statusCode === 404);
});

test('replace and update change the note and bump updatedAt', async () => {
  const note = notes.create({ title: 'A', content: 'x', tags: ['t'] });
  await new Promise((r) => setTimeout(r, 5));

  const patched = notes.update(note.id, { content: 'y' });
  assert.equal(patched.title, 'A');
  assert.equal(patched.content, 'y');
  assert.notEqual(patched.updatedAt, patched.createdAt);

  const replaced = notes.replace(note.id, { title: 'B' });
  assert.equal(replaced.title, 'B');
  assert.equal(replaced.content, ''); // PUT resets missing optional fields
});

test('remove deletes the note, and a second remove is a 404', () => {
  const note = notes.create({ title: 'Temp' });
  notes.remove(note.id);
  assert.throws(() => notes.getById(note.id), (err) => err.statusCode === 404);
  assert.throws(() => notes.remove(note.id), (err) => err.statusCode === 404);
});

test('getAll supports search, tag filter, sorting and pagination', () => {
  notes.create({ title: 'Node basics', content: 'streams', tags: ['node'] });
  notes.create({ title: 'Express guide', content: 'routing', tags: ['node', 'web'] });
  notes.create({ title: 'Cooking', content: 'pasta', tags: ['food'] });

  assert.equal(notes.getAll({ search: 'rout' }).data.length, 1);
  assert.equal(notes.getAll({ tag: 'node' }).data.length, 2);
  assert.equal(notes.getAll({ tag: 'NODE' }).data.length, 2); // case-insensitive

  const sorted = notes.getAll({ sort: 'title' }).data.map((n) => n.title);
  assert.deepEqual(sorted, ['Cooking', 'Express guide', 'Node basics']);

  const page2 = notes.getAll({ sort: 'title', page: 2, limit: 2 });
  assert.equal(page2.data.length, 1);
  assert.deepEqual(page2.meta, { total: 3, page: 2, limit: 2, totalPages: 2 });

  assert.throws(() => notes.getAll({ sort: 'password' }), (err) => err.statusCode === 400);
});
