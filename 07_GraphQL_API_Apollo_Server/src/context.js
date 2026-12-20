import DataLoader from 'dataloader';
import { createDb } from './data.js';

/**
 * A DataLoader collects every .load(key) call made during the same tick, then runs ONE batch
 * function with all the keys. It must return results in the SAME ORDER as the keys.
 */
const byKey = (keys, rows, getKey) => {
  const map = new Map(rows.map((row) => [getKey(row), row]));
  return keys.map((key) => map.get(key) ?? null);
};
const groupBy = (keys, rows, getKey) => {
  const map = new Map(keys.map((key) => [key, []]));
  for (const row of rows) map.get(getKey(row))?.push(row);
  return keys.map((key) => map.get(key));
};

/**
 * Called once per request. Loaders are created per request (never shared between requests),
 * otherwise their cache could leak one user's data to another.
 */
export function createContext(store, { useLoaders = true } = {}) {
  const db = createDb(store);

  const loaders = useLoaders
    ? {
        author: new DataLoader(async (ids) => byKey(ids, await db.getAuthorsByIds(ids), (a) => a.id)),
        reviewsByBook: new DataLoader(async (ids) => groupBy(ids, await db.getReviewsByBookIds(ids), (r) => r.bookId)),
        booksByAuthor: new DataLoader(async (ids) => groupBy(ids, await db.getBooksByAuthorIds(ids), (b) => b.authorId)),
      }
    : null;

  // The same API either way, so resolvers do not care whether batching is on
  return {
    db,
    useLoaders,
    getAuthor: (id) => (loaders ? loaders.author.load(id) : db.getAuthorById(id)),
    getReviews: (bookId) => (loaders ? loaders.reviewsByBook.load(bookId) : db.getReviewsByBookId(bookId)),
    getBooksByAuthor: (authorId) => (loaders ? loaders.booksByAuthor.load(authorId) : db.getBooksByAuthorId(authorId)),
  };
}
