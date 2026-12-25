import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createStore } from '../src/data.js';
import { createContext } from '../src/context.js';
import { resolvers } from '../src/resolvers.js';

const allBooks = async (ctx) => resolvers.Query.books(null, { limit: 10, offset: 0 }, ctx);

const resolveAuthors = async (ctx) => {
  const books = await allBooks(ctx);
  const authors = await Promise.all(books.map((b) => resolvers.Book.author(b, {}, ctx)));
  return { books, authors };
};

test('WITHOUT DataLoader: 1 query for the list + 1 per book (N+1)', async () => {
  const ctx = createContext(createStore(), { useLoaders: false });
  const { books, authors } = await resolveAuthors(ctx);
  assert.equal(books.length, 8);
  assert.equal(ctx.db.stats.queries, 1 + 8);
  assert.equal(authors[0].name, 'Ursula K. Le Guin');
});

test('WITH DataLoader: 1 query for the list + 1 batched query for all authors', async () => {
  const ctx = createContext(createStore(), { useLoaders: true });
  const { authors } = await resolveAuthors(ctx);
  assert.equal(ctx.db.stats.queries, 2);
  assert.deepEqual(authors.map((a) => a.id), ['1', '1', '1', '2', '2', '3', '3', '4']); // order is preserved
});

test('loaders batch reviews and books-per-author too', async () => {
  const ctx = createContext(createStore());
  const books = await allBooks(ctx);
  const before = ctx.db.stats.queries;
  const reviews = await Promise.all(books.map((b) => resolvers.Book.reviews(b, {}, ctx)));
  assert.equal(ctx.db.stats.queries - before, 1);
  assert.deepEqual(reviews.map((r) => r.length), [2, 0, 0, 1, 0, 1, 0, 1]);

  const authors = await ctx.db.getAuthors();
  const counts = await Promise.all(authors.map((a) => resolvers.Author.bookCount(a, {}, ctx)));
  assert.deepEqual(counts, [3, 2, 2, 1]);
});

test('averageRating averages reviews and is null without reviews', async () => {
  const ctx = createContext(createStore());
  assert.equal(await resolvers.Book.averageRating({ id: '1' }, {}, ctx), 4.5);
  assert.equal(await resolvers.Book.averageRating({ id: '2' }, {}, ctx), null);
});

test('a loader returns null for a missing author instead of crashing', async () => {
  const ctx = createContext(createStore());
  assert.equal(await resolvers.Query.author(null, { id: '999' }, ctx), null);
});

test('addReview validates input and the book must exist', async () => {
  const ctx = createContext(createStore());
  const add = (input) => resolvers.Mutation.addReview(null, { input }, ctx);

  const review = await add({ bookId: '2', rating: 5, comment: '  Loved it  ' });
  assert.equal(review.comment, 'Loved it');
  assert.equal(review.id, '6');

  await assert.rejects(add({ bookId: '2', rating: 6, comment: 'x' }), (e) => e.extensions.code === 'BAD_USER_INPUT');
  await assert.rejects(add({ bookId: '2', rating: 3.5, comment: 'x' }), (e) => e.extensions.code === 'BAD_USER_INPUT');
  await assert.rejects(add({ bookId: '2', rating: 3, comment: '   ' }), (e) => e.extensions.code === 'BAD_USER_INPUT');
  await assert.rejects(add({ bookId: '999', rating: 3, comment: 'x' }), (e) => e.extensions.code === 'NOT_FOUND');
});

test('addBook validates author and year', async () => {
  const ctx = createContext(createStore());
  const add = (input) => resolvers.Mutation.addBook(null, { input }, ctx);

  const book = await add({ title: ' Dune ', year: 1965, authorId: '2' });
  assert.equal(book.title, 'Dune');
  await assert.rejects(add({ title: 'X', year: 1965, authorId: '999' }), (e) => e.extensions.code === 'NOT_FOUND');
  await assert.rejects(add({ title: 'X', year: 12, authorId: '1' }), (e) => e.extensions.code === 'BAD_USER_INPUT');
  await assert.rejects(add({ title: '  ', year: 1965, authorId: '1' }), (e) => e.extensions.code === 'BAD_USER_INPUT');
});

test('Query.books enforces limits and filters', async () => {
  const ctx = createContext(createStore());
  const q = (args) => resolvers.Query.books(null, { limit: 10, offset: 0, ...args }, ctx);
  assert.equal((await q({ authorId: '1' })).length, 3);
  assert.equal((await q({ search: 'sol' })).length, 1);
  assert.equal((await q({ limit: 2, offset: 1 })).length, 2);
  await assert.rejects(q({ limit: 500 }), (e) => e.extensions.code === 'BAD_USER_INPUT');
  await assert.rejects(q({ offset: -1 }), (e) => e.extensions.code === 'BAD_USER_INPUT');
});
