# Node.js Projects

A hands-on collection of Node.js projects. Every project is a small, working application built to practise one set of backend skills properly.

## Projects

| Folder | Project | What it covers |
|--------|---------|----------------|
| [`00_Basics`](./00_Basics) | Basics | Core Node.js concepts and the architecture notes the other projects build on |
| [`01_CLI_Todo`](./01_CLI_Todo) | CLI Todo | `fs`, `readline`, `process.argv`, JSON storage |
| [`02_File_Organiser`](./02_File_Organiser) | File Organiser | `path`, streams, async/await, recursive directory work |
| [`03_Raw_HTTP_Server`](./03_Raw_HTTP_Server) | Raw HTTP Server | `http` module without Express, manual routing, parsing request bodies |
| [`04_Notes_CRUD_API`](./04_Notes_CRUD_API) | Notes CRUD API | Express routing, controllers, status codes, error-handling middleware |
| [`05_Auth_JWT_RBAC`](./05_Auth_JWT_RBAC) | Auth with JWT + RBAC | Password hashing, JWT tokens, protected routes, role-based access control |
| [`06_GraphQL_API_Apollo_Server`](./06_GraphQL_API_Apollo_Server) | GraphQL API | Schemas, queries and mutations, resolvers with Apollo Server |
| [`07_Microservices`](./07_Microservices) | Microservices | Independent services that communicate with each other |

## Learning path

The projects are meant to be read in order, and each one adds something new:

1. **Command-line tools (01, 02)**: working with the file system, user input and asynchronous code, with no framework involved.
2. **Building a server by hand (03)**: what a web server actually does (routing, headers, request bodies, status codes) before any framework hides it.
3. **REST with Express (04)**: the same ideas with structure: routes, controllers, validation and centralised error handling.
4. **Security (05)**: registering users, storing passwords safely, issuing tokens, and restricting routes by role.
5. **A different API style (06)**: GraphQL with Apollo Server, where the client asks for exactly the data it needs.
6. **Splitting a system apart (07)**: breaking an application into separate services and connecting them.

## Getting started

**Requirements:** [Node.js](https://nodejs.org/) 18 or newer and npm.

```bash
# clone the repository
git clone https://github.com/Mahira-Khan06/<repository-name>.git
cd <repository-name>

# choose a project
cd 04_Notes_CRUD_API

# install its dependencies and run it
npm install
npm start
```

Each project is self-contained with its own `package.json`, so install and run it from inside its own folder. If a project needs environment variables, copy its `.env.example` to `.env` and fill in the values. Never commit a real `.env` file.

## What I practised

- Writing asynchronous Node.js with callbacks, promises and `async/await`
- Reading and writing files and processing data with streams
- Handling HTTP requests and responses at a low level, then with Express
- Designing REST endpoints with correct status codes and error handling
- Authenticating users with JWT and protecting routes with roles
- Building a GraphQL API with typed schemas and resolvers
- Structuring an application as multiple cooperating services
