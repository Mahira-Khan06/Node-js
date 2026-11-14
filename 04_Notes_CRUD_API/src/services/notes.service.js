import { randomUUID } from 'node:crypto';
import AppError from '../utils/AppError.js';

let notes = [];

const SORTABLE_FIELDS = ['createdAt', 'updatedAt', 'title'];

export function getAll({ search, tag, sort = '-createdAt', page = 1, limit = 10 } = {}) {
  let result = [...notes];

  if (search) {
    const q = search.toLowerCase();
    result = result.filter(
      (n) => n.title.toLowerCase().includes(q) || n.content.toLowerCase().includes(q)
    );
  }

  if (tag) {
    const t = tag.toLowerCase();
    result = result.filter((n) => n.tags.some((x) => x.toLowerCase() === t));
  }

  // sort=title (ascending) or sort=-createdAt (descending)
  const descending = sort.startsWith('-');
  const field = descending ? sort.slice(1) : sort;
  if (!SORTABLE_FIELDS.includes(field)) {
    throw new AppError(`Cannot sort by "${field}". Use one of: ${SORTABLE_FIELDS.join(', ')}`, 400);
  }
  result.sort((a, b) => {
    const cmp = String(a[field]).localeCompare(String(b[field]));
    return descending ? -cmp : cmp;
  });

  const total = result.length;
  const start = (page - 1) * limit;
  return {
    data: result.slice(start, start + limit),
    meta: { total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)) },
  };
}

export function getById(id) {
  const note = notes.find((n) => n.id === id);
  if (!note) throw new AppError(`Note with id "${id}" not found`, 404);
  return note;
}

export function create({ title, content = '', tags = [] }) {
  const now = new Date().toISOString();
  const note = { id: randomUUID(), title, content, tags, createdAt: now, updatedAt: now };
  notes.push(note);
  return note;
}

// PUT: replace the editable fields (missing optional fields reset to defaults)
export function replace(id, { title, content = '', tags = [] }) {
  const note = getById(id);
  Object.assign(note, { title, content, tags, updatedAt: new Date().toISOString() });
  return note;
}

// PATCH: change only the fields that were sent
export function update(id, changes) {
  const note = getById(id);
  Object.assign(note, changes, { updatedAt: new Date().toISOString() });
  return note;
}

export function remove(id) {
  const note = getById(id); // throws 404 if missing
  notes = notes.filter((n) => n !== note);
}

// Test helper
export function _reset() {
  notes = [];
}
