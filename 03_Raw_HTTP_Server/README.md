# 05 · Raw HTTP Server

A small REST-style server built with **only Node's built-in `http` module**. No Express, no dependencies. Building this by hand shows you what Express does for you.

**Concepts practiced:** `http.createServer`, manual routing (with `:params`), parsing query strings with `URL`, reading a request body from a stream, JSON parsing and validation, status codes (200, 201, 204, 400, 404, 405, 413, 500), response headers, error handling.

## Run it

```bash
node server.js          # http://localhost:3000
npm run dev             # auto-restart on changes (node --watch)
```

Try it with curl:

```bash
curl http://localhost:3000/health

curl -X POST http://localhost:3000/api/items \
  -H "Content-Type: application/json" \
  -d '{"name":"First item"}'

curl "http://localhost:3000/api/items?search=first"
curl http://localhost:3000/api/items/1
curl -X PUT http://localhost:3000/api/items/1 -H "Content-Type: application/json" -d '{"name":"Renamed"}'
curl -i -X DELETE http://localhost:3000/api/items/1
```

(`requests.http` has the same calls for the VS Code REST Client extension.)

## Endpoints

| Method | Path | Description | Success |
|--------|------|-------------|---------|
| GET | `/` | HTML home page | 200 |
| GET | `/health` | Health check | 200 |
| GET | `/api/items?search=` | List (optionally filtered) | 200 |
| POST | `/api/items` | Create `{ "name": "..." }` | 201 |
| GET | `/api/items/:id` | Get one | 200 |
| PUT | `/api/items/:id` | Rename | 200 |
| DELETE | `/api/items/:id` | Delete | 204 |

## How it works

1. **Router:** `addRoute('GET', '/api/items/:id', handler)` turns the pattern into a regular expression and stores it. For each request we loop over routes and find the first match on path **and** method.
2. **405 vs 404:** if the path matched but the method didn't, we answer `405` with an `Allow` header. If nothing matched, `404`.
3. **Body parsing:** `req` is a readable stream. We collect `data` chunks, join them on `end`, and `JSON.parse` the result. A size limit protects against huge bodies (`413`).
4. **Errors:** handlers throw `HttpError(status, message)`; one `catch` block turns that into a JSON response. Anything else becomes a `500`.

## Ideas to extend

- [ ] Persist items to a JSON file with `fs.promises`
- [ ] Add CORS headers by hand and handle `OPTIONS` preflight requests
- [ ] Serve static files (see project 06)
- [ ] Add a request-logging and timing helper as reusable "middleware" functions
- [ ] Rewrite this in Express (project 08) and compare the code

## What I learned

_Write 3-4 lines here after you finish the project._
