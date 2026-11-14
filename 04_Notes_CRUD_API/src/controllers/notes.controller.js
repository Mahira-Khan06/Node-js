import * as notesService from '../services/notes.service.js';

const toPositiveInt = (value, fallback) => {
  const n = Number.parseInt(value, 10);
  return Number.isNaN(n) || n < 1 ? fallback : n;
};

export function listNotes(req, res) {
  const { search, tag, sort } = req.query;
  const page = toPositiveInt(req.query.page, 1);
  const limit = Math.min(toPositiveInt(req.query.limit, 10), 50);

  const result = notesService.getAll({ search, tag, sort, page, limit });
  res.status(200).json(result);
}

export function getNote(req, res) {
  res.status(200).json(notesService.getById(req.params.id));
}

export function createNote(req, res) {
  const note = notesService.create(req.validated);
  res.status(201).location(`/api/notes/${note.id}`).json(note);
}

export function replaceNote(req, res) {
  res.status(200).json(notesService.replace(req.params.id, req.validated));
}

export function updateNote(req, res) {
  res.status(200).json(notesService.update(req.params.id, req.validated));
}

export function deleteNote(req, res) {
  notesService.remove(req.params.id);
  res.status(204).end();
}
