/**
 * Raw HTTP Server (no Express)
 * Concepts: http module, manual routing, parsing request bodies,
 *           status codes, headers, JSON responses
 *
 * Run: node server.js   then open http://localhost:3000
 */
import http from 'node:http';
import { fileURLToPath } from 'node:url';

const PORT = process.env.PORT || 3000;
const MAX_BODY_BYTES = 1024 * 1024; // 1 MB

// ---------------------------------------------------------------
// In-memory "database"
// ---------------------------------------------------------------
let items = [];
let nextId = 1;

// ---------------------------------------------------------------
// Tiny router: addRoute('GET', '/api/items/:id', handler)
// ---------------------------------------------------------------
const routes = [];

function addRoute(method, pattern, handler) {
  const keys = [];
  const source = pattern.replace(/:([A-Za-z_]+)/g, (_, key) => {
    keys.push(key);
    return '([^/]+)';
  });
  routes.push({ method, regex: new RegExp(`^${source}/?$`), keys, handler });
}

// ---------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------
function sendJson(res, status, data, headers = {}) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    ...headers,
  });
  res.end(body);
}

function sendHtml(res, status, html) {
  res.writeHead(status, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(html);
}

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

// Request bodies arrive as a stream of chunks. Collect them, then parse.
function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;

    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(new HttpError(413, 'Request body too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });

    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf-8');
      if (!raw) return resolve(undefined);

      const type = req.headers['content-type'] || '';
      if (type.includes('application/json')) {
        try {
          resolve(JSON.parse(raw));
        } catch {
          reject(new HttpError(400, 'Invalid JSON body'));
        }
      } else {
        resolve(raw);
      }
    });

    req.on('error', reject);
  });
}

function requireName(body) {
  if (!body || typeof body !== 'object' || typeof body.name !== 'string' || !body.name.trim()) {
    throw new HttpError(400, 'Body must be JSON like { "name": "something" }');
  }
  return body.name.trim();
}

function findItem(id) {
  const item = items.find((i) => i.id === Number(id));
  if (!item) throw new HttpError(404, `Item ${id} not found`);
  return item;
}

// ---------------------------------------------------------------
// Routes
// ---------------------------------------------------------------
addRoute('GET', '/', (req, res) => {
  sendHtml(
    res,
    200,
    `<h1>Raw HTTP Server</h1>
     <p>Built with only Node's <code>http</code> module.</p>
     <ul>
       <li>GET /health</li>
       <li>GET /api/items?search=foo</li>
       <li>POST /api/items &nbsp;{ "name": "..." }</li>
       <li>GET /api/items/:id</li>
       <li>PUT /api/items/:id &nbsp;{ "name": "..." }</li>
       <li>DELETE /api/items/:id</li>
     </ul>`
  );
});

addRoute('GET', '/health', (req, res) => {
  sendJson(res, 200, { status: 'ok', uptime: process.uptime() });
});

addRoute('GET', '/api/items', (req, res, { query }) => {
  const search = (query.get('search') || '').toLowerCase();
  const result = search ? items.filter((i) => i.name.toLowerCase().includes(search)) : items;
  sendJson(res, 200, { count: result.length, data: result });
});

addRoute('POST', '/api/items', async (req, res) => {
  const name = requireName(await readBody(req));
  const item = { id: nextId++, name, createdAt: new Date().toISOString() };
  items.push(item);
  sendJson(res, 201, item, { Location: `/api/items/${item.id}` });
});

addRoute('GET', '/api/items/:id', (req, res, { params }) => {
  sendJson(res, 200, findItem(params.id));
});

addRoute('PUT', '/api/items/:id', async (req, res, { params }) => {
  const item = findItem(params.id);
  item.name = requireName(await readBody(req));
  item.updatedAt = new Date().toISOString();
  sendJson(res, 200, item);
});

addRoute('DELETE', '/api/items/:id', (req, res, { params }) => {
  const item = findItem(params.id);
  items = items.filter((i) => i !== item);
  res.writeHead(204); // 204 No Content: success, nothing to send back
  res.end();
});

// ---------------------------------------------------------------
// The server: match the path, then the method
// ---------------------------------------------------------------
const server = http.createServer(async (req, res) => {
  const started = Date.now();
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  res.on('finish', () => {
    console.log(`${req.method} ${url.pathname} ${res.statusCode} ${Date.now() - started}ms`);
  });

  try {
    const allowed = [];

    for (const route of routes) {
      const match = url.pathname.match(route.regex);
      if (!match) continue;

      if (route.method !== req.method) {
        allowed.push(route.method);
        continue;
      }

      const params = Object.fromEntries(route.keys.map((key, i) => [key, decodeURIComponent(match[i + 1])]));
      return await route.handler(req, res, { params, query: url.searchParams });
    }

    // Path matched but not the method -> 405. Nothing matched at all -> 404.
    if (allowed.length > 0) {
      return sendJson(res, 405, { error: `Method ${req.method} not allowed` }, { Allow: allowed.join(', ') });
    }
    sendJson(res, 404, { error: `Route not found: ${req.method} ${url.pathname}` });
  } catch (err) {
    if (err instanceof HttpError) {
      return sendJson(res, err.status, { error: err.message });
    }
    console.error(err);
    sendJson(res, 500, { error: 'Internal Server Error' });
  }
});

// Only start listening when run directly (so the file can be imported in tests)
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  server.listen(PORT, () => console.log(`Server running at http://localhost:${PORT}`));
}

export default server;
