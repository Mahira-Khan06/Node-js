# Auth with JWT + RBAC

Register and log in with bcrypt-hashed passwords, short-lived access tokens and rotating refresh tokens in httpOnly cookies, and role-based middleware that protects admin routes. Built with Node.js and Express.

## Setup

```bash
npm install
```

1. Copy `.env.example` to `.env`.
2. Fill in `ACCESS_SECRET` and `REFRESH_SECRET` with two different long random strings. You can generate one with:
   ```bash
   node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
   ```
3. Run `npm run dev`. The server starts on `http://localhost:3000`.

To try the endpoints, open `requests.http` in VS Code with the **REST Client** extension, or use Postman or Thunder Client. All of them keep cookies between requests.

## Endpoints

| Method | Route | Access | What it does |
|---|---|---|---|
| POST | `/auth/register` | public | Create a user (always role `user`) |
| POST | `/auth/login` | public | Check the password, set both cookies |
| POST | `/auth/refresh` | refresh cookie | Rotate to a new token pair |
| POST | `/auth/logout` | public | Revoke the refresh token, clear cookies |
| GET | `/api/me` | logged in | Return the current user |
| GET | `/api/admin/users` | admin only | List all users |

A seeded admin account (`admin@example.com` / `admin12345`, changeable in `.env`) lets you try the admin route.

## How it works

- **bcrypt:** passwords are hashed with a salt before they are stored, and compared with `bcrypt.compare`. This project uses `bcryptjs`, a pure JavaScript version, so it installs on any machine without compiling anything. The API is the same as `bcrypt`.
- **Access token (15 min):** a signed JWT holding the user id and role, sent with every request.
- **Refresh token (7 days):** only used at `/auth/refresh`. It carries a unique id that the server stores, so tokens can be revoked.
- **Cookies:** both tokens are `httpOnly` (not readable by browser JavaScript) and `sameSite: strict` (not sent on cross-site requests). The refresh cookie is limited to the `/auth` path.
- **Rotation and reuse detection:** every refresh token works once. If an already-used one shows up again, the server assumes it was stolen and ends all of that user's sessions.
- **RBAC:** `authenticate` verifies the access token and sets `req.user`, then `requireRole("admin")` allows or rejects the request with a 403.

## Notes

- Users and refresh tokens are kept in memory to keep the project small, so they reset when the server restarts. A database would replace `src/store.js`.
- A role is stored inside the access token, so a role change takes effect when the token is next refreshed (within 15 minutes).
- Set `NODE_ENV=production` when deploying, so cookies are only sent over HTTPS.

## Structure

```
src/
  server.js        app setup and error handling
  store.js         in-memory users and refresh tokens
  tokens.js        sign and verify tokens, set cookies
  middleware.js    authenticate and requireRole
  routes/auth.js   register, login, refresh, logout
  routes/api.js    /me and the admin route
requests.http      requests to try in VS Code
```