import { Router } from 'express';
import * as controller from '../controllers/notes.controller.js';
import { validateNote } from '../middleware/validateNote.js';

const router = Router();

router.get('/', controller.listNotes);
router.post('/', validateNote(), controller.createNote);

router.get('/:id', controller.getNote);
router.put('/:id', validateNote(), controller.replaceNote);
router.patch('/:id', validateNote({ partial: true }), controller.updateNote);
router.delete('/:id', controller.deleteNote);

export default router;
