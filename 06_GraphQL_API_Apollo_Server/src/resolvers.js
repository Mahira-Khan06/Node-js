import { GraphQLError } from 'graphql';

const userError = (message, code = 'BAD_USER_INPUT') => new GraphQLError(message, { extensions: { code } });

export const resolvers = {
  Query: {

    books: async (_, { limit, offset, authorId, search }, { db }) => {
      if (limit < 1 || limit > 50) throw userError('limit must be between 1 and 50');
      if (offset < 0) throw userError('offset cannot be negative');
      return db.getBooks({ limit, offset, authorId, search });
    },
    book: (_, { id }, { db }) => db.getBookById(id),
    authors: (_, __, { db }) => db.getAuthors(),
    author: (_, { id }, ctx) => ctx.getAuthor(id),
  },

  Book: {
    author: (book, _, ctx) => ctx.getAuthor(book.authorId),
    reviews: (book, _, ctx) => ctx.getReviews(book.id),
    averageRating: async (book, _, ctx) => {
      const reviews = await ctx.getReviews(book.id);
      if (!reviews.length) return null;
      return Math.round((reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length) * 10) / 10;
    },
  },

  Author: {
    books: (author, _, ctx) => ctx.getBooksByAuthor(author.id),
    bookCount: async (author, _, ctx) => (await ctx.getBooksByAuthor(author.id)).length,
  },

  Review: {
    book: (review, _, { db }) => db.getBookById(review.bookId),
  },

  Mutation: {
    addBook: async (_, { input }, ctx) => {
      const title = input.title.trim();
      if (!title) throw userError('title cannot be empty');
      if (!Number.isInteger(input.year) || input.year < 1000 || input.year > new Date().getFullYear() + 1) throw userError('year is not valid');
      if (!(await ctx.getAuthor(input.authorId))) throw userError(`Author ${input.authorId} does not exist`, 'NOT_FOUND');
      return ctx.db.addBook({ ...input, title });
    },
    addReview: async (_, { input }, ctx) => {
      if (!Number.isInteger(input.rating) || input.rating < 1 || input.rating > 5) throw userError('rating must be an integer from 1 to 5');
      const comment = input.comment.trim();
      if (!comment || comment.length > 500) throw userError('comment must be 1-500 characters');
      if (!(await ctx.db.getBookById(input.bookId))) throw userError(`Book ${input.bookId} does not exist`, 'NOT_FOUND');
      return ctx.db.addReview({ ...input, comment });
    },
  },
};
