import { ApolloServer } from '@apollo/server';
import { startStandaloneServer } from '@apollo/server/standalone';
import { typeDefs } from './schema.js';
import { resolvers } from './resolvers.js';
import { createStore } from './data.js';
import { createContext } from './context.js';

const PORT = Number(process.env.PORT) || 4000;
const store = createStore();

const queryCounterPlugin = {
  async requestDidStart() {
    return {
      async willSendResponse({ response, contextValue }) {
        if (response.body.kind === 'single') {
          response.body.singleResult.extensions = {
            ...response.body.singleResult.extensions,
            dbQueries: contextValue.db.stats.queries,
            dataloader: contextValue.useLoaders,
          };
        }
      },
    };
  },
};

const server = new ApolloServer({ typeDefs, resolvers, plugins: [queryCounterPlugin] });

const { url } = await startStandaloneServer(server, {
  listen: { port: PORT },

  context: async ({ req }) => createContext(store, { useLoaders: req.headers['x-no-dataloader'] !== '1' }),
});

console.log(`GraphQL API ready at ${url}  (open it in a browser for Apollo Sandbox)`);
