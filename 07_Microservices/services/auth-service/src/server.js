import { createApp } from './app.js';
import { createAuthService } from './authService.js';

const { JWT_SECRET, ADMIN_EMAIL, ADMIN_PASSWORD, PORT = 3001 } = process.env;
if (!JWT_SECRET) { console.error('JWT_SECRET is required'); process.exit(1); }

const auth = createAuthService({ jwtSecret: JWT_SECRET });

if (ADMIN_EMAIL && ADMIN_PASSWORD) {
  await auth.register({ email: ADMIN_EMAIL, password: ADMIN_PASSWORD, name: 'Admin' }, { role: 'admin' });
  console.log(`[auth] admin account ready: ${ADMIN_EMAIL}`);
}

createApp({ auth }).listen(PORT, () => console.log(`[auth] listening on ${PORT}`));
