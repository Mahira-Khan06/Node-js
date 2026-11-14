# 08 · Notes CRUD API

A REST API for notes built with **Express**. Data lives in memory (it resets when the server restarts), which keeps the focus on Express itself: routing, controllers, services, validation, status codes and error-handling middleware.

**Concepts practiced:** Express routing with `Router`, route params and query strings, controller/service separation, request validation middleware, correct HTTP status codes, 404 handler, centralised error handler, pagination/search/sort, `node:test`.

## Run it

```bash
npm install
npm run dev        # http://localhost:3000 (auto-restarts on change)
npm test           # runs all tests with the built-in Node test runner
```

> `tests/notes.service.test.js` needs no dependencies. `tests/notes.api.test.js` starts the real app, so it needs `npm install` first.

## Project structure

```
src/
├── server.js                  # starts the server, handles shutdown signals
├── app.js                     # builds the Express app: middleware -> routes -> 404 -> error handler
├── routes/notes.routes.js     # URL + method -> controller (and validation middleware)
├── controllers/notes.controller.js   # HTTP in/out: read req, call service, set status code
├── services/notes.service.js  # business logic + in-memory store
├── middleware/
│   ├── validateNote.js        # checks req.body, fills req.validated
│   ├── requestLogger.js
│   ├── notFound.js            # unknown route -> 404
│   └── errorHandler.js        # one place that formats every error
└── utils/AppError.js          # error with a status code
tests/
```

## Endpoints

| Method | Path | Description | Success | Errors |
|--------|------|-------------|---------|--------|
| GET | `/health` | Health check | 200 | |
| GET | `/api/notes` | List notes. Query: `search`, `tag`, `sort` (`title`, `-createdAt`, ...), `page`, `limit` (max 50) | 200 | 400 bad sort |
| POST | `/api/notes` | Create a note | 201 + `Location` header | 400 validation |
| GET | `/api/notes/:id` | Get one note | 200 | 404 |
| PUT | `/api/notes/:id` | Replace a note (title required) | 200 | 400, 404 |
| PATCH | `/api/notes/:id` | Update some fields | 200 | 400, 404 |
| DELETE | `/api/notes/:id` | Delete a note | 204 | 404 |

**Note shape**

```json
{
  "id": "b3f1c2e4-...",
  "title": "Learn Express",
  "content": "Routes, controllers, middleware",
  "tags": ["node", "express"],
  "createdAt": "2026-11-14T10:00:00.000Z",
  "updatedAt": "2026-11-14T10:00:00.000Z"
}
```

**Error shape**

```json
{ "error": { "message": "Validation failed", "details": [{ "field": "title", "message": "..." }] } }
```

## How a request flows

```
request -> express.json() -> requestLogger -> router -> validateNote -> controller -> service
                                                              |                        |
                                                  AppError -> errorHandler <-----------+
```

1. `express.json()` parses the body into `req.body`.
2. The router picks the handler by method + path.
3. `validateNote` checks the body; if it is wrong it calls `next(new AppError(..., 400))`.
4. The controller calls the service and sends the response.
5. Any error (thrown or passed to `next`) skips the remaining handlers and lands in `errorHandler`.

Express 5 forwards errors thrown in route handlers (including async ones) to the error handler automatically.

## Ideas to extend

- [ ] Replace the in-memory array with a JSON file, then with MongoDB (next project)
- [ ] Add a `pinned` boolean and a `GET /api/notes?pinned=true` filter
- [ ] Add rate limiting and `helmet` / `cors` middleware
- [ ] Add Swagger/OpenAPI docs
- [ ] Add a `DELETE /api/notes` bulk delete with a confirmation query param

## What I learned

_Write 3-4 lines here after you finish the project._
