
export const typeDefs = /* GraphQL */ `#graphql
  type Author {
    id: ID!
    name: String!
    books: [Book!]!
    bookCount: Int!
  }

  type Book {
    id: ID!
    title: String!
    year: Int!
    author: Author!
    reviews: [Review!]!
    averageRating: Float
  }

  type Review {
    id: ID!
    rating: Int!
    comment: String!
    book: Book!
  }

  type Query {
    books(limit: Int = 10, offset: Int = 0, authorId: ID, search: String): [Book!]!
    book(id: ID!): Book
    authors: [Author!]!
    author(id: ID!): Author
  }

  input AddBookInput {
    title: String!
    year: Int!
    authorId: ID!
  }

  input AddReviewInput {
    bookId: ID!
    rating: Int!
    comment: String!
  }

  type Mutation {
    addBook(input: AddBookInput!): Book!
    addReview(input: AddReviewInput!): Review!
  }
`;
