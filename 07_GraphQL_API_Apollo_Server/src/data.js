export function createStore() {
  return {
    authors: [
      { id: '1', name: 'Ursula K. Le Guin' },
      { id: '2', name: 'Isaac Asimov' },
      { id: '3', name: 'Octavia E. Butler' },
      { id: '4', name: 'Stanislaw Lem' },
    ],
    books: [
      { id: '1', title: 'A Wizard of Earthsea', year: 1968, authorId: '1' },
      { id: '2', title: 'The Left Hand of Darkness', year: 1969, authorId: '1' },
      { id: '3', title: 'The Dispossessed', year: 1974, authorId: '1' },
      { id: '4', title: 'Foundation', year: 1951, authorId: '2' },
      { id: '5', title: 'I, Robot', year: 1950, authorId: '2' },
      { id: '6', title: 'Kindred', year: 1979, authorId: '3' },
      { id: '7', title: 'Parable of the Sower', year: 1993, authorId: '3' },
      { id: '8', title: 'Solaris', year: 1961, authorId: '4' },
    ],
    reviews: [
      { id: '1', bookId: '1', rating: 5, comment: 'A classic.' },
      { id: '2', bookId: '1', rating: 4, comment: 'Charming and wise.' },
      { id: '3', bookId: '4', rating: 5, comment: 'Epic in scope.' },
      { id: '4', bookId: '6', rating: 5, comment: 'Powerful.' },
      { id: '5', bookId: '8', rating: 4, comment: 'Strange and brilliant.' },
    ],
    nextIds: { book: 9, review: 6 },
  };
}

export function createDb(store) {
  const stats = { queries: 0 };
  const query = (fn) => {
    stats.queries++;
    return Promise.resolve().then(fn);
  };

  return {
    stats,

    getAuthorById: (id) => query(() => store.authors.find((a) => a.id === id) ?? null),
    getReviewsByBookId: (bookId) => query(() => store.reviews.filter((r) => r.bookId === bookId)),
    getBooksByAuthorId: (authorId) => query(() => store.books.filter((b) => b.authorId === authorId)),
    getAuthorsByIds: (ids) => query(() => store.authors.filter((a) => ids.includes(a.id))),
    getReviewsByBookIds: (ids) => query(() => store.reviews.filter((r) => ids.includes(r.bookId))),
    getBooksByAuthorIds: (ids) => query(() => store.books.filter((b) => ids.includes(b.authorId))),

    getBooks: ({ limit, offset, authorId, search }) =>
      query(() => {
        let rows = store.books;
        if (authorId) rows = rows.filter((b) => b.authorId === authorId);
        if (search) rows = rows.filter((b) => b.title.toLowerCase().includes(search.toLowerCase()));
        return rows.slice(offset, offset + limit);
      }),
    getBookById: (id) => query(() => store.books.find((b) => b.id === id) ?? null),
    getAuthors: () => query(() => [...store.authors]),

    addBook: ({ title, year, authorId }) =>
      query(() => {
        const book = { id: String(store.nextIds.book++), title, year, authorId };
        store.books.push(book);
        return book;
      }),
    addReview: ({ bookId, rating, comment }) =>
      query(() => {
        const review = { id: String(store.nextIds.review++), bookId, rating, comment };
        store.reviews.push(review);
        return review;
      }),
  };
}
