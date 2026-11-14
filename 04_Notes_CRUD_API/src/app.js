import express from 'express';
import notesRouter from './routes/notes.routes.js';
import requestLogger from './middleware/requestLogger.js';
import notFound from './middleware/notFound.js';
import errorHandler from './middleware/errorHandler.js';

const app = express();

// 1. Global middleware (runs for every request, in this order)
app.use(express.json());
app.use(requestLogger);

// 2. Routes
app.get('/health', (req, res) => res.status(200).json({ status: 'ok' }));
app.use('/api/notes', notesRouter);

// 3. After all routes: 404 handler, then the error handler (must be last)
app.use(notFound);
app.use(errorHandler);

export default app;
