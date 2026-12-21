# 11 · Auth with JWT + Roles (RBAC)

Registration, login, **access + refresh tokens**, secure cookies, token rotation, and role-based access control (`user`, `moderator`, `admin`).

**Concepts practiced:** password hashing with bcrypt, JWT signing and verification, short-lived access tokens, httpOnly refresh cookies, refresh token **rotation and reuse detection**, `authenticate` and `authorize` middleware, 401 vs 403, login rate limiting, timing-attack awareness, safe error messages.

## Run it

```bash
npm install
cp .env.example .env         # set real secrets; an admin is created from ADMIN_EMAIL/ADMIN_PASSWORD
npm run dev                  # http://localhost:3000
npm test                     # store, middleware and validator tests need no packages;
                             # auth.service tests need npm install
```

Users are stored in `data/users.json` (a small file store, so the focus stays on auth). Swap `UserStore` for MongoDB or Postgres later.

## Endpoints

| Method | Path | Access | Description |
|--------|------|--------|-------------|
| POST | `/auth/register` | public | Create a `user` account |
| POST | `/auth/login` | public (rate limited) | Returns `accessToken`; sets the `refreshToken` cookie |
| POST | `/auth/refresh` | cookie | New access token + **new** refresh cookie |
| POST | `/auth/logout` | cookie | Revoke this device's session |
| POST | `/auth/logout-all` | logged in | Revoke every session |
| GET | `/users/me` | logged in | Current user |
| GET | `/users` | admin | List users |
| PATCH | `/users/:id/role` | admin | Change role (`user`, `moderator`, `admin`) |
| DELETE | `/users/:id` | admin | Delete a user |
| GET | `/moderation/queue` | moderator, admin | Example staff route |
| GET | `/admin/stats` | admin | Example admin route |

Send the access token as `Authorization: Bearer <token>`.

## The token flow

```
login ──► access token (15 min, in JSON body, kept in memory by the client)
      └─► refresh token (7 days, httpOnly cookie, only sent to /auth/*)

API call with expired access token ─► 401 { code: "TOKEN_EXPIRED" }
client calls POST /auth/refresh    ─► new access token + NEW refresh token (old one dies)
someone re-uses an old refresh token ─► all sessions revoked (probable theft)
```

## Security decisions worth understanding

- **bcrypt, never plain hashes.** Passwords are limited to 72 characters because bcrypt ignores the rest.
- **Same error for "unknown email" and "wrong password"**, and a dummy hash comparison, so attackers cannot discover which emails exist.
- **Refresh tokens are stored hashed** (SHA-256), like passwords, so a leaked data file cannot be used to log in.
- **Role lives inside the access token**, so a role change only takes effect when the token expires (max 15 min). For instant revocation, look the user up on each request (trade-off: one extra lookup).
- **Public sign-up can never create an admin.** Only trusted server code passes a role.
- The cookie uses `sameSite: strict`, `httpOnly` and `secure` in production. Serve the API over HTTPS in production.

## Ideas to extend

- [ ] Email verification and password reset with one-time tokens
- [ ] Move users to MongoDB or PostgreSQL
- [ ] Add `helmet` and a stricter, Redis-backed rate limiter
- [ ] Add an audit log of logins and role changes
- [ ] Permission-based access (e.g. `posts:delete`) instead of only roles

## What I learned

_Write 3-4 lines here after you finish the project._
