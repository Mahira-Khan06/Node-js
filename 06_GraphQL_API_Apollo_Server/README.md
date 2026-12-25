# 15 · GraphQL API

A books / authors / reviews API built with **Apollo Server 4**, including a live demonstration and fix of the **N+1 problem** with **DataLoader**.

**Concepts practiced:** GraphQL schema (types, queries, mutations, inputs, non-null `!`), resolvers `(parent, args, context)`, field resolvers, per-request context, **DataLoader batching and caching**, error codes with `GraphQLError`, Apollo plugins, over-fetching vs under-fetching (REST vs GraphQL).

## Run it

```bash
npm install
npm run dev          # http://localhost:4000 (opens Apollo Sandbox in the browser)
npm test             # resolver tests, including the N+1 query counts
```

Example queries are in `queries.graphql`. With curl:

```bash
curl -s localhost:4000 -H "Content-Type: application/json" \
  -d '{"query":"{ books(limit: 10) { title author { name } reviews { rating } } }"}'
```

## See the N+1 problem

Every response includes `extensions.dbQueries`: how many "database queries" the request caused.

1. Run `BooksWithAuthors` from `queries.graphql`: **3 queries** (1 for the books, 1 batched query for all their authors, 1 batched query for all their reviews).
2. Add the request header `x-no-dataloader: 1` and run it again: **25 queries** (1 for the books, then 8 for authors + 8 for reviews + 8 more for `averageRating`, one set per book).

Why? GraphQL runs `Book.author` once per book. Without batching each call hits the database. `DataLoader` waits until all resolvers in the same tick have asked, then runs **one** query for all the keys (`WHERE id IN (...)`).

## Files

| File | Role |
|------|------|
| `schema.js` | The GraphQL schema (SDL) |
| `resolvers.js` | How each field gets its data, plus mutation validation |
| `context.js` | Per-request context: db, DataLoaders (created per request on purpose, so cached data never leaks across users) |
| `data.js` | Fake database that counts queries |
| `server.js` | Apollo Server + the query-counter plugin |

## DataLoader rules to remember

- The batch function must return an array **the same length and order as the keys** (use `null` for missing ones).
- Create loaders **per request**, never globally.
- Batching only works if the loads happen in the same tick: use `Promise.all`, not a `for ... await` loop.

## Ideas to extend

- [ ] Pagination with cursors (Relay-style connections)
- [ ] Authentication in `context` (reuse project 11) and field-level permissions
- [ ] Query depth and complexity limits to stop abusive queries
- [ ] Subscriptions for new reviews
- [ ] Replace `data.js` with Prisma/Mongo and use real `IN` queries

## What I learned

_Write 3-4 lines here after you finish the project._
